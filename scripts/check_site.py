#!/usr/bin/env python3
"""Offline checks for the built Hugo site.

Checks internal links, duplicate ids, image alt attributes, key 404 metadata,
the search index permalinks, and simple size budgets. Standard library only.

Usage: python3 scripts/check_site.py public [--site-url https://.../blog/]
"""
import argparse
import json
import posixpath
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
SKIP_PREFIXES = ("#", "mailto:", "tel:", "javascript:", "data:", "blob:")


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = []
        self.links = []
        self.images = []

    def handle_starttag(self, tag, attrs):
        attr = {name: (value if value is not None else "") for name, value in attrs}
        if attr.get("id"):
            self.ids.append(attr["id"])
        if tag in ("a", "link") and attr.get("href"):
            self.links.append(attr["href"])
        elif tag in ("script", "img", "source", "iframe") and attr.get("src"):
            self.links.append(attr["src"])
        if tag == "img":
            self.images.append(attr)

    handle_startendtag = handle_starttag


def default_site_url(public_dir):
    """Read baseURL from hugo.yaml if present, otherwise use the production URL."""
    config = Path("hugo.yaml")
    if config.exists():
        match = re.search(r"^baseURL:\s*[\"']?([^\"'\s]+)", config.read_text(encoding="utf-8"), flags=re.M)
        if match:
            return match.group(1)
    return "https://splaytree1212.github.io/blog/"


def resolve_target(href, site_url, page_rel):
    """Return the file path inside public/ for an internal href, or None if external."""
    if not href or href.startswith(SKIP_PREFIXES):
        return None
    parsed = urlsplit(href)
    site = urlsplit(site_url)
    base_path = site.path if site.path.endswith("/") else site.path + "/"
    if parsed.scheme in ("http", "https"):
        if parsed.netloc.lower() != site.netloc.lower():
            return None
        path = parsed.path
    elif parsed.scheme:
        return None
    else:
        path = parsed.path
    if not path:
        return None
    if path.startswith(base_path):
        target = path[len(base_path):]
    elif path == base_path.rstrip("/"):
        target = ""
    elif path.startswith("/"):
        # Root-relative URL outside the configured site sub-path.
        return ("__OUTSIDE__", path)
    else:
        target = posixpath.normpath(posixpath.join(posixpath.dirname(page_rel), path))
    target = unquote(target).lstrip("/")
    if target in ("", "."):
        target = "index.html"
    elif target.endswith("/"):
        target += "index.html"
    return target


def target_exists(public_dir, target):
    candidate = public_dir / target
    if candidate.is_file():
        return True
    if not candidate.suffix:
        return (public_dir / target / "index.html").is_file()
    return False


def check_site(public_dir, site_url=None, max_total_mb=5.0, max_index_kb=2048):
    public_dir = Path(public_dir)
    if not public_dir.is_dir():
        return [f"public directory not found: {public_dir}"]
    if not site_url:
        site_url = default_site_url(public_dir)
    site_url = site_url.rstrip("/") + "/"
    errors = []
    html_files = sorted(public_dir.rglob("*.html"))
    if not html_files:
        errors.append("no HTML files found")
    for path in html_files:
        rel = path.relative_to(public_dir).as_posix()
        text = path.read_text(encoding="utf-8", errors="replace")
        parser = PageParser()
        try:
            parser.feed(text)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{rel}: HTML parse error: {exc}")
            continue
        seen_ids = {}
        for element_id in parser.ids:
            seen_ids[element_id] = seen_ids.get(element_id, 0) + 1
        for element_id, count in seen_ids.items():
            if count > 1:
                errors.append(f"{rel}: duplicate id {element_id!r} ({count} times)")
        for image in parser.images:
            if "alt" not in image:
                errors.append(f"{rel}: <img> without alt attribute ({image.get('src', '')})")
        for href in parser.links:
            target = resolve_target(href, site_url, rel)
            if target is None:
                continue
            if isinstance(target, tuple):
                errors.append(f"{rel}: root-relative link outside site base path: {href}")
                continue
            if not target_exists(public_dir, target):
                errors.append(f"{rel}: broken internal link {href} -> {target}")
        title = TITLE_RE.search(text)
        if not title or not title.group(1).strip():
            errors.append(f"{rel}: missing or empty <title>")

    not_found = public_dir / "404.html"
    if not not_found.is_file():
        errors.append("404.html is missing")
    else:
        text = not_found.read_text(encoding="utf-8", errors="replace")
        if "noindex" not in text:
            errors.append("404.html should contain a noindex robots meta tag")
        title = TITLE_RE.search(text)
        if not title or "页面不存在" not in title.group(1):
            errors.append("404.html should have the Chinese title 页面不存在")
        if "404 Page not found" in text:
            errors.append("404.html still contains the English default title")

    index_path = public_dir / "index.json"
    if not index_path.is_file():
        errors.append("index.json is missing")
    else:
        try:
            docs = json.loads(index_path.read_text(encoding="utf-8"))
        except ValueError as exc:
            errors.append(f"index.json is not valid JSON: {exc}")
            docs = []
        if not isinstance(docs, list):
            errors.append("index.json should be a JSON array")
            docs = []
        site = urlsplit(site_url)
        base_path = site.path if site.path.endswith("/") else site.path + "/"
        for doc in docs:
            if not isinstance(doc, dict) or not doc.get("permalink"):
                errors.append("index.json entry is missing permalink")
                continue
            href = doc["permalink"]
            target = None
            if href.startswith("/"):
                if href.startswith(base_path):
                    target = unquote(href[len(base_path):]).lstrip("/") or "index.html"
                    if target.endswith("/"):
                        target += "index.html"
                else:
                    errors.append(f"index.json permalink outside site base path: {href}")
                    continue
            else:
                target = resolve_target(href, site_url, "index.json")
            if isinstance(target, tuple) or target is None or not target_exists(public_dir, target):
                errors.append(f"index.json permalink missing in build output: {doc['permalink']}")

    total_bytes = sum(path.stat().st_size for path in public_dir.rglob("*") if path.is_file())
    limit_bytes = int(max_total_mb * 1024 * 1024)
    if total_bytes > limit_bytes:
        errors.append(f"site output too large: {total_bytes / 1024 / 1024:.2f} MiB > {max_total_mb} MiB budget")
    if index_path.is_file():
        index_bytes = index_path.stat().st_size
        if index_bytes > max_index_kb * 1024:
            errors.append(f"index.json too large: {index_bytes / 1024:.0f} KiB > {max_index_kb} KiB budget")
    return errors


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("public_dir", nargs="?", default="public")
    parser.add_argument("--site-url", default=None)
    parser.add_argument("--max-total-mb", type=float, default=5.0)
    parser.add_argument("--max-index-kb", type=int, default=2048)
    args = parser.parse_args(argv)
    errors = check_site(args.public_dir, args.site_url, args.max_total_mb, args.max_index_kb)
    if errors:
        print(f"check_site: {len(errors)} problem(s) found")
        for error in errors[:60]:
            print(f"::error::{error}")
        if len(errors) > 60:
            print(f"... and {len(errors) - 60} more")
        return 1
    print("check_site: all checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
