#!/usr/bin/env python3
"""Unit tests for scripts/check_site.py and scripts/check_external_links.py."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_external_links as cel  # noqa: E402
import check_site as cs  # noqa: E402


class CheckSiteTest(unittest.TestCase):
    def make_site(self, root):
        root = Path(root)
        (root / "posts" / "hello").mkdir(parents=True)
        (root / "index.html").write_text(
            '<html><head><title>首页 | Blog</title></head><body>'
            '<a href="/blog/posts/hello/">hello</a>'
            '<a href="https://example.com/">external</a>'
            '<img src="/blog/posts/hello/pic.png" alt=""></body></html>',
            encoding="utf-8",
        )
        (root / "posts" / "hello" / "index.html").write_text(
            '<html><head><title>Hello | Blog</title></head><body>'
            '<a href="/blog/">home</a><div id="toc"></div></body></html>',
            encoding="utf-8",
        )
        (root / "posts" / "hello" / "pic.png").write_bytes(b"png")
        (root / "404.html").write_text(
            '<html><head><title>页面不存在 | Blog</title>'
            '<meta name="robots" content="noindex, nofollow"></head><body>404</body></html>',
            encoding="utf-8",
        )
        (root / "index.json").write_text(
            '[{"title": "Hello", "permalink": "/blog/posts/hello/", "year": "2026"}]',
            encoding="utf-8",
        )
        return root

    def test_valid_site_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_site(tmp)
            self.assertEqual(cs.check_site(root, "https://example.github.io/blog/"), [])

    def test_broken_link_and_duplicate_id_and_missing_alt(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_site(tmp)
            page = root / "posts" / "hello" / "index.html"
            page.write_text(
                '<html><head><title>Hello</title></head><body>'
                '<a href="/blog/missing/">missing</a>'
                '<img src="/blog/nope.png">'
                '<div id="dup"></div><div id="dup"></div></body></html>',
                encoding="utf-8",
            )
            errors = cs.check_site(root, "https://example.github.io/blog/")
            joined = "\n".join(errors)
            self.assertIn("broken internal link", joined)
            self.assertIn("duplicate id 'dup'", joined)
            self.assertIn("without alt attribute", joined)

    def test_404_and_index_regressions(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = self.make_site(tmp)
            (root / "404.html").write_text(
                "<html><head><title>404 Page not found | Blog</title></head></html>",
                encoding="utf-8",
            )
            (root / "index.json").write_text(
                '[{"title": "X", "permalink": "/blog/posts/gone/"}]', encoding="utf-8"
            )
            errors = "\n".join(cs.check_site(root, "https://example.github.io/blog/"))
            self.assertIn("noindex", errors)
            self.assertIn("页面不存在", errors)
            self.assertIn("English default title", errors)
            self.assertIn("permalink missing", errors)


class CheckExternalLinksTest(unittest.TestCase):
    def test_extract_urls_strips_punctuation(self):
        text = "见 https://example.com/a。还有 https://example.com/b, 和 (https://example.com/c)"
        self.assertEqual(
            cel.extract_urls_from_text(text),
            ["https://example.com/a", "https://example.com/b", "https://example.com/c"],
        )

    def test_extract_friend_links(self):
        config = (
            "params:\n"
            "  friendLinks:\n"
            '    - name: "A"\n'
            '      url: "https://a.example/"\n'
            "  other:\n"
            '    url: "https://ignored.example/"\n'
        )
        self.assertEqual(cel.extract_friend_links(config), ["https://a.example/"])

    def test_evaluate_status(self):
        self.assertEqual(cel.evaluate_status(200), "ok")
        self.assertEqual(cel.evaluate_status(302), "ok")
        self.assertEqual(cel.evaluate_status(403), "unverifiable")
        self.assertEqual(cel.evaluate_status(404), "dead")
        self.assertEqual(cel.evaluate_status(500), "dead")


if __name__ == "__main__":
    unittest.main()
