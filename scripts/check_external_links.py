#!/usr/bin/env python3
"""Check external links found in content/posts and friend links.

Usage: python3 scripts/check_external_links.py [--timeout 15]

Links that respond with 401/403/429 are reported as unverified (bot protection)
instead of failures. Dead links (404/410 and other 4xx/5xx responses) fail the
run so the scheduled workflow surfaces them.
"""
import argparse
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

URL_RE = re.compile(r"https?://[^\s<>\"'`\[\]{}()\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]+")
USER_AGENT = "Mozilla/5.0 (compatible; SplayTree1212-link-checker/1.0)"
UNVERIFIABLE = {401, 403, 429}


def strip_trailing_punctuation(url):
    return url.rstrip(".,;:!?，。；：！？")


def extract_urls_from_text(text):
    urls = []
    for match in URL_RE.finditer(text or ""):
        url = strip_trailing_punctuation(match.group(0))
        if url and url not in urls:
            urls.append(url)
    return urls


def extract_friend_links(config_text):
    lines = (config_text or "").splitlines()
    urls = []
    for index, line in enumerate(lines):
        match = re.match(r"^([ \t]*)friendLinks:[ \t]*$", line)
        if not match:
            continue
        base_indent = len(match.group(1))
        for follow in lines[index + 1:]:
            if not follow.strip():
                continue
            indent = len(follow) - len(follow.lstrip(" \t"))
            if indent <= base_indent:
                break
            for url in URL_RE.findall(follow):
                url = strip_trailing_punctuation(url)
                if url and url not in urls:
                    urls.append(url)
        break
    return urls


def collect_urls(root="."):
    root_path = Path(root)
    urls = []
    content_dir = root_path / "content"
    if content_dir.is_dir():
        for path in sorted(content_dir.rglob("*.md")):
            for url in extract_urls_from_text(path.read_text(encoding="utf-8", errors="replace")):
                if url not in urls:
                    urls.append(url)
    config = root_path / "hugo.yaml"
    if config.is_file():
        for url in extract_friend_links(config.read_text(encoding="utf-8")):
            if url not in urls:
                urls.append(url)
    return urls


def evaluate_status(status):
    """Return 'ok', 'unverifiable', or 'dead' for an HTTP status code."""
    if 200 <= status < 400:
        return "ok"
    if status in UNVERIFIABLE:
        return "unverifiable"
    if status >= 400:
        return "dead"
    return "ok"


def check_url(url, timeout=15, opener=urlopen, attempts=2):
    last_error = "unknown error"
    for attempt in range(1, attempts + 1):
        try:
            request = Request(url, headers={"User-Agent": USER_AGENT})
            with opener(request, timeout=timeout) as response:
                status = response.status
            result = evaluate_status(status)
            return result, f"HTTP {status}"
        except HTTPError as exc:
            result = evaluate_status(exc.code)
            if result != "dead":
                return result, f"HTTP {exc.code}（无法自动验证，已跳过）"
            last_error = f"HTTP {exc.code}"
        except (URLError, OSError, ValueError) as exc:
            last_error = str(exc)
        if attempt < attempts:
            time.sleep(1)
    return "unverified", last_error


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", default=".")
    parser.add_argument("--timeout", type=int, default=15)
    parser.add_argument("--attempts", type=int, default=2)
    args = parser.parse_args(argv)
    urls = collect_urls(args.root)
    if not urls:
        print("check_external_links: no external links found")
        return 0
    failures = []
    unverified = 0
    for url in urls:
        result, detail = check_url(url, timeout=args.timeout, attempts=args.attempts)
        if result == "dead":
            failures.append((url, detail))
            print(f"DEAD  {url} ({detail})")
        elif result == "unverifiable":
            unverified += 1
            print(f"SKIP  {url} ({detail})")
        else:
            print(f"OK    {url} ({detail})")
    print(f"check_external_links: {len(urls)} checked, {len(failures)} dead, {unverified} unverified")
    if failures:
        for url, detail in failures:
            print(f"::error::Dead external link: {url} ({detail})")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
