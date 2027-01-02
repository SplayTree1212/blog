#!/usr/bin/env python3
"""Unit tests for scripts/fetch_goatcounter.py (standard library only)."""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_goatcounter as fgc  # noqa: E402


class FakeResponse:
    def __init__(self, body):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def read(self):
        return self.body


class FakeOpener:
    def __init__(self, responses):
        self.responses = list(responses)
        self.requests = []

    def __call__(self, request, timeout=20):
        self.requests.append((request, timeout))
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return FakeResponse(response)


class ConfigTest(unittest.TestCase):
    def test_parse_goatcounter_code(self):
        text = (
            "title: blog\n"
            "params:\n"
            "  goatcounter:\n"
            '    code: "splaytree1212"\n'
            "  other: 1\n"
        )
        self.assertEqual(fgc.parse_goatcounter_code(text), "splaytree1212")
        self.assertEqual(fgc.parse_goatcounter_code("title: blog\n"), "")
        self.assertEqual(fgc.parse_goatcounter_code("params:\n  goatcounter:\n    code: \n"), "")

    def test_parse_count(self):
        self.assertEqual(fgc.parse_count("0"), 0)
        self.assertEqual(fgc.parse_count(1234), 1234)
        self.assertEqual(fgc.parse_count("1,234"), 1234)
        self.assertEqual(fgc.parse_count("12,345,678"), 12345678)
        for bad in (",,", "12,34", "1.5", "", "abc", True):
            with self.assertRaises(ValueError):
                fgc.parse_count(bad)

    def test_read_existing_total(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "goatcounter.json"
            self.assertIsNone(fgc.read_existing_total(path))
            path.write_text('{"total": 7}\n', encoding="utf-8")
            self.assertEqual(fgc.read_existing_total(path), 7)
            path.write_text('{"total": "7"}\n', encoding="utf-8")
            self.assertIsNone(fgc.read_existing_total(path))
            path.write_text("not json", encoding="utf-8")
            self.assertIsNone(fgc.read_existing_total(path))
            path.write_text('{"total": true}\n', encoding="utf-8")
            self.assertIsNone(fgc.read_existing_total(path))


class FetchTest(unittest.TestCase):
    def test_fetch_success(self):
        opener = FakeOpener([b'{"count": "1,234"}'])
        logs = []
        total = fgc.fetch_total(
            "demo",
            old_total=100,
            opener=opener,
            log=logs.append,
            sleep=lambda _: None,
        )
        self.assertEqual(total, 1234)
        request, timeout = opener.requests[0]
        self.assertTrue(request.full_url.startswith("https://demo.goatcounter.com/counter/TOTAL.json?end="))
        self.assertEqual(timeout, 20)
        self.assertEqual(request.get_header("User-agent"), fgc.USER_AGENT)
        self.assertIn("GoatCounter total: 1234", logs[0])

    def test_fetch_retries_with_new_cache_key(self):
        opener = FakeOpener([OSError("network down"), b'{"count": 42}'])
        sleeps = []
        logs = []
        total = fgc.fetch_total("demo", opener=opener, log=logs.append, sleep=sleeps.append)
        self.assertEqual(total, 42)
        self.assertEqual(sleeps, [2])
        self.assertEqual(len(opener.requests), 2)
        self.assertNotEqual(opener.requests[0][0].full_url, opener.requests[1][0].full_url)
        self.assertTrue(any("attempt 1/3 failed" in line for line in logs))

    def test_collect_page_paths_and_base_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "a.md").write_text('---\nslug: "A-Post"\n---\n', encoding="utf-8")
            (root / "b.md").write_text("---\ntitle: B\n---\n", encoding="utf-8")
            (root / "_index.md").write_text("---\ntitle: x\n---\n", encoding="utf-8")
            self.assertEqual(
                fgc.collect_page_paths(root, "https://example.com/blog/"),
                ["/blog/posts/a-post/", "/blog/posts/b/"],
            )
            self.assertEqual(fgc.collect_page_paths(root / "missing", "https://example.com/blog/"), [])
        self.assertEqual(
            fgc.parse_base_url('baseURL: "https://example.com/blog/"\n'),
            "https://example.com/blog/",
        )
        self.assertEqual(fgc.parse_base_url("title: x\n"), fgc.DEFAULT_BASE_URL)

    def test_fetch_page_total_uses_path_segment(self):
        opener = FakeOpener([b'{"count": "5"}'])
        total = fgc.fetch_page_total(
            "demo",
            "/blog/posts/中文/",
            opener=opener,
            log=lambda _: None,
            sleep=lambda _: None,
        )
        self.assertEqual(total, 5)
        url = opener.requests[0][0].full_url
        self.assertIn("/counter/blog/posts/%E4%B8%AD%E6%96%87/.json?end=", url)


    def test_fetch_rejects_decreasing_and_bad_values(self):
        bad = [b'{"count": "99"}', b'{"count": "oops"}', b'{"other": 1}']
        opener = FakeOpener(bad)
        logs = []
        total = fgc.fetch_total(
            "demo",
            old_total=100,
            opener=opener,
            log=logs.append,
            sleep=lambda _: None,
        )
        self.assertIsNone(total)
        joined = "\n".join(logs)
        self.assertIn("lower than the existing snapshot", joined)
        self.assertIn("unexpected count value", joined)
        self.assertIn("missing the count field", joined)
        self.assertIn("keeping the existing", joined)


class MainTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.config = self.root / "hugo.yaml"
        self.data = self.root / "data.json"
        self.content = self.root / "posts"
        self.content.mkdir()
        self.base_args = [
            "--config", str(self.config),
            "--data", str(self.data),
            "--content-dir", str(self.content),
        ]
        self.output = self.root / "gh_output.txt"
        self.old_output = os.environ.get("GITHUB_OUTPUT")
        os.environ["GITHUB_OUTPUT"] = str(self.output)
        self.addCleanup(self._restore_output)

    def _restore_output(self):
        if self.old_output is None:
            os.environ.pop("GITHUB_OUTPUT", None)
        else:
            os.environ["GITHUB_OUTPUT"] = self.old_output

    def outputs(self):
        if not self.output.exists():
            return {}
        lines = [line for line in self.output.read_text(encoding="utf-8").splitlines() if line]
        return dict(line.split("=", 1) for line in lines)

    def test_missing_code_keeps_snapshot(self):
        self.config.write_text("title: x\n", encoding="utf-8")
        self.data.write_text('{"total": 7}\n', encoding="utf-8")
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(fgc.main(self.base_args), 0)
        self.assertIn("not set", buf.getvalue())
        self.assertEqual(self.data.read_text(encoding="utf-8"), '{"total": 7}\n')

    def test_success_updates_file_and_output(self):
        self.config.write_text("params:\n  goatcounter:\n    code: demo\n", encoding="utf-8")
        self.data.write_text('{"total": 7}\n', encoding="utf-8")
        with mock.patch.object(fgc, "fetch_total", return_value=8) as fetch:
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(fgc.main(self.base_args), 0)
        self.assertEqual(fetch.call_args.kwargs["old_total"], 7)
        self.assertEqual(self.data.read_text(encoding="utf-8"), '{"total": 8}\n')
        self.assertEqual(self.outputs(), {"changed": "true", "total": "8"})

    def test_same_total_marks_unchanged(self):
        self.config.write_text("params:\n  goatcounter:\n    code: demo\n", encoding="utf-8")
        self.data.write_text('{"total": 7}\n', encoding="utf-8")
        with mock.patch.object(fgc, "fetch_total", return_value=7):
            self.assertEqual(fgc.main(self.base_args), 0)
        self.assertEqual(self.outputs(), {"changed": "false", "total": "7"})

    def test_per_post_counts_are_fetched_and_saved(self):
        self.config.write_text(
            'baseURL: "https://example.com/blog/"\nparams:\n  goatcounter:\n    code: demo\n',
            encoding="utf-8",
        )
        (self.content / "hello.md").write_text('---\ntitle: "Hello"\n---\n', encoding="utf-8")
        (self.content / "custom.md").write_text('---\ntitle: "Custom"\nslug: "my-slug"\n---\n', encoding="utf-8")
        (self.content / "_index.md").write_text("---\ntitle: posts\n---\n", encoding="utf-8")
        with mock.patch.object(fgc, "fetch_total", return_value=8), mock.patch.object(
            fgc, "fetch_page_total", side_effect=[3, 5]
        ) as fetch_page:
            self.assertEqual(fgc.main(self.base_args), 0)
        called_paths = [call.args[1] for call in fetch_page.call_args_list]
        self.assertEqual(called_paths, ["/blog/posts/hello/", "/blog/posts/my-slug/"])
        data = json.loads(self.data.read_text(encoding="utf-8"))
        self.assertEqual(data["total"], 8)
        self.assertEqual(data["pages"], {"/blog/posts/hello/": 3, "/blog/posts/my-slug/": 5})
        self.assertEqual(self.outputs(), {"changed": "true", "total": "8"})

    def test_unchanged_page_counts_keep_snapshot_and_mark_unchanged(self):
        self.config.write_text(
            'baseURL: "https://example.com/blog/"\nparams:\n  goatcounter:\n    code: demo\n',
            encoding="utf-8",
        )
        (self.content / "hello.md").write_text('---\ntitle: "Hello"\n---\n', encoding="utf-8")
        self.data.write_text(
            '{"total": 7, "pages": {"/blog/posts/hello/": 3}}\n', encoding="utf-8"
        )
        with mock.patch.object(fgc, "fetch_total", return_value=7), mock.patch.object(
            fgc, "fetch_page_total", return_value=3
        ):
            self.assertEqual(fgc.main(self.base_args), 0)
        self.assertEqual(self.outputs(), {"changed": "false", "total": "7"})


    def test_failure_keeps_existing_snapshot(self):
        self.config.write_text("params:\n  goatcounter:\n    code: demo\n", encoding="utf-8")
        self.data.write_text('{"total": 7}\n', encoding="utf-8")
        with mock.patch.object(fgc, "fetch_total", return_value=None):
            self.assertEqual(fgc.main(self.base_args), 0)
        self.assertEqual(self.data.read_text(encoding="utf-8"), '{"total": 7}\n')
        self.assertEqual(self.outputs(), {"changed": "false"})


if __name__ == "__main__":
    unittest.main()
