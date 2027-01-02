#!/usr/bin/env python3
"""Unit and integration tests for scripts/issue_to_post.py (standard library only)."""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import issue_to_post as itp  # noqa: E402


class ParseHelpersTest(unittest.TestCase):
    def test_parse_body_with_headers(self):
        body = "slug: My-Post\r\ntags: 随笔，技术、随笔\r\nsummary: 一句话\r\n\r\n# 正文\r\n\r\n内容"
        meta, md = itp.parse_body(body)
        self.assertEqual(meta, {"slug": "My-Post", "tags": "随笔，技术、随笔", "summary": "一句话"})
        self.assertEqual(md, "# 正文\n\n内容\n")

    def test_parse_body_without_headers_keeps_body(self):
        meta, md = itp.parse_body("\n\n# 标题\n\n正文")
        self.assertEqual(meta, {})
        self.assertEqual(md, "# 标题\n\n正文\n")

    def test_parse_body_supports_fullwidth_colon_and_stops_at_text(self):
        meta, md = itp.parse_body("slug：demo\ntags：a, b\n正文第一行\nslug: ignored")
        self.assertEqual(meta, {"slug": "demo", "tags": "a, b"})
        self.assertEqual(md, "正文第一行\nslug: ignored\n")

    def test_parse_body_empty(self):
        self.assertEqual(itp.parse_body(None), ({}, "\n"))
        self.assertEqual(itp.parse_body("   \n\n"), ({}, "\n"))

    def test_split_list(self):
        self.assertEqual(itp.split_list("随笔, 技术，随笔、Python"), ["随笔", "技术", "Python"])
        self.assertEqual(itp.split_list(""), [])
        self.assertEqual(itp.split_list(" , ，、 "), [])

    def test_plain_text(self):
        md = "# 标题\n\n这是**加粗**与[链接](https://example.com)和`code`。\n\n```py\nprint(1)\n```\n\n![图](a.png)\n\n> 引用 &amp; 内容"
        self.assertEqual(itp.plain_text(md), "标题 这是加粗与链接和code。 引用 & 内容")

    def test_yq_is_json_string(self):
        value = '他说"你好"\n第二行\\结束'
        self.assertEqual(json.loads(itp.yq(value)), value)


class FrontMatterTest(unittest.TestCase):
    SAMPLE = (
        "---\n"
        'title: "Hello \\"world\\""\n'
        'date: 2026-12-30T10:00:00+08:00\n'
        "draft: false\n"
        'slug: "my-post"\n'
        "summary: 'it''s fine'\n"
        "---\n\nbody\n"
    )

    def test_front_matter_value(self):
        self.assertEqual(itp.front_matter_value(self.SAMPLE, "title"), 'Hello "world"')
        self.assertEqual(itp.front_matter_value(self.SAMPLE, "date"), "2026-12-30T10:00:00+08:00")
        self.assertEqual(itp.front_matter_value(self.SAMPLE, "slug"), "my-post")
        self.assertEqual(itp.front_matter_value(self.SAMPLE, "summary"), "it's fine")
        self.assertEqual(itp.front_matter_value(self.SAMPLE, "missing"), "")
        self.assertEqual(itp.front_matter_value("no front matter", "slug"), "")

    def test_front_matter_value_tolerates_yaml_comments(self):
        text = (
            "---\n"
            'slug: "my-post" # keep the published URL\n'
            "alias: 'a''b' # note\n"
            "plain: value # note\n"
            "---\n"
        )
        self.assertEqual(itp.front_matter_value(text, "slug"), "my-post")
        self.assertEqual(itp.front_matter_value(text, "alias"), "a'b")
        self.assertEqual(itp.front_matter_value(text, "plain"), "value")

    def test_base_url_and_post_url(self):
        base = itp.read_base_url()
        self.assertTrue(base.endswith("/"))
        self.assertEqual(itp.build_post_url("https://example.com/blog", "demo", 7), "https://example.com/blog/posts/demo/")
        self.assertEqual(itp.build_post_url("https://example.com/blog/", "", 7), "https://example.com/blog/posts/issue-7/")
        # Hugo lowercases the URL segment even for a hand-edited slug.
        self.assertEqual(itp.build_post_url("https://example.com/blog", "Keep_Me", 7), "https://example.com/blog/posts/keep_me/")

    def test_front_matter_extra_lines(self):
        text = (
            "---\n"
            'title: "Hello"\n'
            "ShowToc: false\n"
            "cover:\n"
            "  image: cover.png\n"
            "slug: demo\n"
            "hiddenInHomeList: true # keep\n"
            "tags: [\"随笔\"]\n"
            "---\n\nbody\n"
        )
        self.assertEqual(
            itp.front_matter_extra_lines(text),
            ["ShowToc: false", "cover:", "  image: cover.png", "hiddenInHomeList: true # keep"],
        )
        self.assertEqual(itp.front_matter_extra_lines("no front matter"), [])

    def test_front_matter_extra_lines_preserves_comments(self):
        text = (
            "---\n"
            "# top note\n"
            'title: "Hello"\n'
            "ShowToc: false\n"
            "# between note\n"
            "slug: demo # keep\n"
            "cover:\n"
            "  image: cover.png\n"
            "# tail note\n"
            "---\n"
        )
        self.assertEqual(
            itp.front_matter_extra_lines(text),
            [
                "# top note",
                "ShowToc: false",
                "# between note",
                "cover:",
                "  image: cover.png",
                "# tail note",
            ],
        )

    def test_read_base_url_from_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = Path(tmp) / "hugo.yaml"
            cfg.write_text('baseURL: "https://blog.example.com/sub/"\n', encoding="utf-8")
            self.assertEqual(itp.read_base_url(cfg), "https://blog.example.com/sub/")
            cfg.write_text("title: x\n", encoding="utf-8")
            self.assertEqual(itp.read_base_url(cfg), itp.DEFAULT_BASE_URL)
            self.assertEqual(itp.read_base_url(Path(tmp) / "missing.yaml"), itp.DEFAULT_BASE_URL)


class SlugTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.posts = Path(self.tmp.name)
        (self.posts / "_index.md").write_text("---\ntitle: posts\n---\n", encoding="utf-8")
        (self.posts / "existing.md").write_text("---\ntitle: x\n---\n", encoding="utf-8")
        (self.posts / "issue-1.md").write_text("---\ntitle: y\nslug: custom-slug\n---\n", encoding="utf-8")

    def test_slug_in_use(self):
        current = self.posts / "existing.md"
        self.assertEqual(itp.slug_in_use(self.posts, "existing", current), None)
        self.assertEqual(itp.slug_in_use(self.posts, "custom-slug", current), self.posts / "issue-1.md")
        self.assertIsNone(itp.slug_in_use(self.posts, "_index", current))
        self.assertIsNone(itp.slug_in_use(self.posts, "free", current))
        mixed_case = self.posts / "MixedCase.md"
        mixed_case.write_text("---\ntitle: z\n---\n", encoding="utf-8")
        self.assertEqual(itp.slug_in_use(self.posts, "mixedcase", current), mixed_case)

    def test_slug_in_use_handles_yaml_comments_and_quotes(self):
        current = self.posts / "existing.md"
        commented = self.posts / "issue-2.md"
        commented.write_text(
            "---\ntitle: commented\nslug: commented-slug # keep the URL\n---\n",
            encoding="utf-8",
        )
        quoted = self.posts / "issue-3.md"
        quoted.write_text(
            '---\ntitle: quoted\nSlug: "quoted-slug" # note\n---\n',
            encoding="utf-8",
        )
        single = self.posts / "issue-4.md"
        single.write_text(
            "---\ntitle: single\nslug: 'single-slug' # note\n---\n",
            encoding="utf-8",
        )
        self.assertEqual(itp.slug_in_use(self.posts, "commented-slug", current), commented)
        self.assertEqual(itp.slug_in_use(self.posts, "quoted-slug", current), quoted)
        self.assertEqual(itp.slug_in_use(self.posts, "single-slug", current), single)
        self.assertIsNone(itp.slug_in_use(self.posts, "commented", current))

    def test_new_post_slug_validation_and_conflict(self):
        out = self.posts / "issue-2.md"
        self.assertEqual(itp.choose_slug({"slug": "Good-Slug"}, None, 2, self.posts, out), "good-slug")
        self.assertEqual(itp.choose_slug({"slug": "bad slug!"}, None, 2, self.posts, out), "")
        self.assertEqual(itp.choose_slug({}, None, 2, self.posts, out), "")
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(itp.choose_slug({"slug": "existing"}, None, 2, self.posts, out), "")
        self.assertIn("conflicts", buf.getvalue())

    def test_update_never_changes_published_slug(self):
        old = (self.posts / "issue-1.md").read_text(encoding="utf-8")
        out = self.posts / "issue-1.md"
        self.assertEqual(itp.choose_slug({"slug": "new-slug"}, old, 1, self.posts, out), "custom-slug")
        self.assertEqual(itp.choose_slug({}, old, 1, self.posts, out), "custom-slug")
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(itp.choose_slug({"slug": ""}, old, 1, self.posts, out), "custom-slug")
        self.assertIn("ignored", buf.getvalue())

        old_no_slug = "---\ntitle: old\n---\n"
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(itp.choose_slug({"slug": "late-slug"}, old_no_slug, 2, self.posts, out), "")
        self.assertIn("ignored", buf.getvalue())

        # Keep a hand-edited slug even if it does not match the strict pattern.
        old_hand = '---\ntitle: old\nslug: "Keep_Me" # hand edited\n---\n'
        self.assertEqual(itp.choose_slug({}, old_hand, 3, self.posts, out), "Keep_Me")
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(itp.choose_slug({"slug": "other"}, old_hand, 3, self.posts, out), "Keep_Me")
        self.assertIn("ignored", buf.getvalue())
        self.assertEqual(itp.choose_slug({"slug": "issue-3"}, "---\ntitle: old\nslug: null\n---\n", 3, self.posts, out), "")


class MainFlowTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "hugo.yaml").write_text('baseURL: "https://example.com/blog/"\n', encoding="utf-8")
        (self.root / "content" / "posts").mkdir(parents=True)
        self.output = self.root / "github_output.txt"
        self.old_cwd = os.getcwd()
        os.chdir(self.root)
        self.addCleanup(os.chdir, self.old_cwd)
        self.old_output = os.environ.get("GITHUB_OUTPUT")
        os.environ["GITHUB_OUTPUT"] = str(self.output)
        self.addCleanup(self._restore_output)
        self.old_event_path = os.environ.get("GITHUB_EVENT_PATH")
        self.addCleanup(self._restore_event_path)

    def _restore_output(self):
        if self.old_output is None:
            os.environ.pop("GITHUB_OUTPUT", None)
        else:
            os.environ["GITHUB_OUTPUT"] = self.old_output

    def _restore_event_path(self):
        if self.old_event_path is None:
            os.environ.pop("GITHUB_EVENT_PATH", None)
        else:
            os.environ["GITHUB_EVENT_PATH"] = self.old_event_path

    def write_event(self, number, title, body):
        path = self.root / f"event-{number}.json"
        path.write_text(json.dumps({"issue": {"number": number, "title": title, "body": body}}), encoding="utf-8")
        return path

    def run_main(self, event_path):
        self.output.write_text("", encoding="utf-8")
        with contextlib.redirect_stdout(io.StringIO()):
            itp.main([str(event_path)])
        lines = [line for line in self.output.read_text(encoding="utf-8").splitlines() if line]
        return dict(line.split("=", 1) for line in lines)

    def test_create_update_and_freeze_slug(self):
        event = self.write_event(12, "  My   Title ", "slug: first-slug\ntags: 随笔, 技术\nsummary: 摘要\n\n正文\n")
        out = self.run_main(event)
        post = self.root / "content" / "posts" / "issue-12.md"
        text = post.read_text(encoding="utf-8")
        self.assertEqual(out["file"], str(Path("content/posts/issue-12.md")))
        self.assertEqual(out["changed"], "true")
        self.assertEqual(out["is_new"], "true")
        self.assertEqual(out["url"], "https://example.com/blog/posts/first-slug/")
        self.assertEqual(out["commit_message"], "post: My Title (#12)")
        self.assertIn('title: "My Title"', text)
        self.assertIn('summary: "摘要"', text)
        self.assertIn('slug: "first-slug"', text)
        self.assertIn('tags: ["随笔", "技术"]', text)
        self.assertIn("date: ", text)
        first_date = itp.front_matter_value(text, "date")

        # Editing the issue: date is preserved, slug attempts are ignored.
        event2 = self.write_event(12, "My Title", "slug: second-slug\ntags: 随笔\n\n新的正文\n")
        out2 = self.run_main(event2)
        text2 = post.read_text(encoding="utf-8")
        self.assertEqual(out2["is_new"], "false")
        self.assertEqual(out2["changed"], "true")
        self.assertEqual(out2["url"], "https://example.com/blog/posts/first-slug/")
        self.assertIn('slug: "first-slug"', text2)
        self.assertNotIn("second-slug", text2)
        self.assertEqual(itp.front_matter_value(text2, "date"), first_date)
        self.assertTrue(text2.endswith("新的正文\n"))

        # Same content again: no change.
        out3 = self.run_main(event2)
        self.assertEqual(out3["changed"], "false")
        self.assertEqual(out3["is_new"], "false")

    def test_default_slug_and_summary(self):
        body = "## 小标题\n\n" + "这是一段很长的正文。" * 12
        event = self.write_event(3, "", body)
        out = self.run_main(event)
        post = self.root / "content" / "posts" / "issue-3.md"
        text = post.read_text(encoding="utf-8")
        self.assertEqual(out["url"], "https://example.com/blog/posts/issue-3/")
        self.assertIn('title: "无标题文章 3"', text)
        self.assertNotIn("\nslug:", text)
        summary = itp.front_matter_value(text, "summary")
        self.assertTrue(summary.endswith("…"))
        self.assertEqual(len(summary), 81)
        self.assertIn("tags: []", text)

    def test_update_preserves_manual_front_matter(self):
        event = self.write_event(15, "Manual", "summary: 旧摘要\n\n旧正文\n")
        self.run_main(event)
        post = self.root / "content" / "posts" / "issue-15.md"
        text = post.read_text(encoding="utf-8")
        text = text.replace("\n---\n\n", "\n# manual note\nShowToc: false\ncover:\n  image: cover.png\n---\n\n", 1)
        post.write_text(text, encoding="utf-8")

        event2 = self.write_event(15, "Manual Updated", "summary: 新摘要\n\n新正文\n")
        out = self.run_main(event2)
        text2 = post.read_text(encoding="utf-8")
        self.assertEqual(out["changed"], "true")
        self.assertIn('title: "Manual Updated"', text2)
        self.assertIn('summary: "新摘要"', text2)
        self.assertIn("# manual note", text2)
        self.assertIn("ShowToc: false", text2)
        self.assertIn("cover:\n  image: cover.png", text2)
        self.assertTrue(text2.endswith("新正文\n"))
        self.assertNotIn("旧摘要", text2)

        # Unchanged content still produces no diff.
        out3 = self.run_main(event2)
        self.assertEqual(out3["changed"], "false")

    def test_renamed_post_is_updated_instead_of_duplicated(self):
        event = self.write_event(21, "Renamed", "slug: renamed-post\n\n正文\n")
        out = self.run_main(event)
        post = self.root / "content" / "posts" / "issue-21.md"
        self.assertEqual(out["is_new"], "true")
        self.assertIn("issue: 21", post.read_text(encoding="utf-8"))

        renamed = self.root / "content" / "posts" / "renamed-post.md"
        post.rename(renamed)
        event2 = self.write_event(21, "Renamed Updated", "slug: renamed-post\n\n更新后的正文\n")
        out2 = self.run_main(event2)
        self.assertEqual(out2["is_new"], "false")
        self.assertEqual(out2["changed"], "true")
        self.assertEqual(out2["file"], str(Path("content/posts/renamed-post.md")))
        self.assertFalse((self.root / "content" / "posts" / "issue-21.md").exists())
        text = renamed.read_text(encoding="utf-8")
        self.assertIn('title: "Renamed Updated"', text)
        self.assertIn("更新后的正文", text)
        self.assertIn('slug: "renamed-post"', text)
        self.assertEqual(itp.verify_existing_slug(itp.load_issue(event2)), 0)

    def test_check_slug_after_rebase(self):
        event = self.write_event(16, "Slug", "slug: frozen-slug\n\n正文\n")
        self.run_main(event)
        issue = itp.load_issue(event)
        self.assertEqual(itp.verify_existing_slug(issue), 0)

        other = self.root / "content" / "posts" / "other.md"
        other.write_text('---\ntitle: "Other"\nslug: "frozen-slug"\n---\n', encoding="utf-8")
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(itp.verify_existing_slug(issue), 1)
        self.assertIn("conflicts", buf.getvalue())
        with contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(SystemExit) as ctx:
                itp.main(["--check-slug", str(event)])
        self.assertEqual(ctx.exception.code, 1)

        other.unlink()
        with contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(SystemExit) as ctx:
                itp.main(["--check-slug", str(event)])
        self.assertEqual(ctx.exception.code, 0)

        missing = self.root / "event-missing.json"
        missing.write_text(json.dumps({"issue": {"number": 999, "title": "x", "body": ""}}), encoding="utf-8")
        with contextlib.redirect_stdout(io.StringIO()) as buf:
            self.assertEqual(itp.verify_existing_slug(itp.load_issue(missing)), 1)
        self.assertIn("missing", buf.getvalue())

    def test_missing_event_path_exits(self):
        os.environ.pop("GITHUB_EVENT_PATH", None)
        with self.assertRaises(SystemExit):
            itp.main([])
        bad = self.root / "bad.json"
        bad.write_text("{}", encoding="utf-8")
        with self.assertRaises(SystemExit):
            itp.main([str(bad)])


if __name__ == "__main__":
    unittest.main()
