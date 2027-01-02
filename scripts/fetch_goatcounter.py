#!/usr/bin/env python3
"""Fetch GoatCounter page view counts and update data/goatcounter.json.

Usage: python3 scripts/fetch_goatcounter.py [--config hugo.yaml] [--data data/goatcounter.json]

Fetches the all-time total and, for every post under content/posts, the count
for its permalink. The public counter API is cached by GoatCounter, so each
attempt uses a random far-future ``end`` date to get a fresh cache key.

Failures are warnings: existing snapshot values are kept. When GITHUB_OUTPUT is
set, writes ``changed=true|false`` so scheduled deployments can skip a rebuild
that would not change any displayed number.
"""
import argparse
import json
import os
import random
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

DEFAULT_CONFIG = Path("hugo.yaml")
DEFAULT_DATA = Path("data/goatcounter.json")
DEFAULT_CONTENT_DIR = Path("content/posts")
DEFAULT_BASE_URL = "https://splaytree1212.github.io/blog/"
USER_AGENT = "github-actions-blog-build"
COUNT_RE = re.compile(r"\d{1,3}(?:,\d{3})*|\d+")


def parse_goatcounter_code(config_text):
    """Return params.goatcounter.code from hugo.yaml text, or an empty string."""
    match = re.search(
        r"^[ \t]*goatcounter:[ \t]*\n((?:[ \t]+.*(?:\n|$))+)",
        config_text,
        flags=re.M,
    )
    if not match:
        return ""
    code_match = re.search(
        r"^[ \t]+code:[ \t]*[\"']?([A-Za-z0-9-]+)", match.group(1), flags=re.M
    )
    return code_match.group(1) if code_match else ""


def parse_base_url(config_text):
    match = re.search(r'^baseURL:\s*["\']?([^"\'\s]+)', config_text or "", flags=re.M)
    if match:
        base = match.group(1).strip()
        if base:
            return base.rstrip("/") + "/"
    return DEFAULT_BASE_URL


def read_existing_total(path):
    """Read the integer total from the snapshot file, or None if unavailable."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    total = data.get("total") if isinstance(data, dict) else None
    return total if isinstance(total, int) and not isinstance(total, bool) else None


def read_existing_pages(path):
    """Read the snapshot's per-page counts mapping (permalink -> integer)."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    pages = data.get("pages") if isinstance(data, dict) else None
    if not isinstance(pages, dict):
        return {}
    return {
        str(key): value
        for key, value in pages.items()
        if isinstance(value, int) and not isinstance(value, bool)
    }


def parse_count(value):
    """Validate a GoatCounter count value (plain integer or thousands commas)."""
    text = str(value).strip()
    if not COUNT_RE.fullmatch(text):
        raise ValueError(f"unexpected count value: {value!r}")
    return int(text.replace(",", ""))


def _request_count(
    code,
    counter_segment,
    *,
    old_value=None,
    attempts=3,
    timeout=20,
    opener=urlopen,
    today=date.today,
    rng=None,
    sleep=time.sleep,
    log=print,
):
    if rng is None:
        rng = random.SystemRandom()
    for attempt in range(1, attempts + 1):
        end_date = today() + timedelta(days=rng.randrange(365 * 50, 365 * 1000))
        url = f"https://{code}.goatcounter.com/counter/{counter_segment}.json?end={end_date.isoformat()}"
        try:
            request = Request(url, headers={"User-Agent": USER_AGENT})
            with opener(request, timeout=timeout) as response:
                data = json.load(response)
            if not isinstance(data, dict) or "count" not in data:
                raise ValueError("response is missing the count field")
            total = parse_count(data["count"])
            if old_value is not None and total < old_value:
                raise ValueError(
                    f"new total {total} is lower than the existing snapshot {old_value}"
                )
            label = "total" if counter_segment == "TOTAL" else counter_segment
            log(f"GoatCounter {label}: {total} (fresh range end {end_date.isoformat()}, attempt {attempt})")
            return total
        except Exception as exc:  # noqa: BLE001 - report and retry any fetch failure
            log(f"::warning::GoatCounter fetch attempt {attempt}/{attempts} failed for {counter_segment}: {exc}")
            if attempt < attempts:
                sleep(2 * attempt)
    log(f"::warning::GoatCounter unavailable for {counter_segment}; keeping the existing snapshot value.")
    if old_value is not None:
        log(f"Existing snapshot value: {old_value}")
    return None


def fetch_total(code, old_total=None, attempts=3, timeout=20, **kwargs):
    return _request_count(code, "TOTAL", old_value=old_total, attempts=attempts, timeout=timeout, **kwargs)


def fetch_page_total(code, permalink, attempts=2, timeout=20, **kwargs):
    """Fetch the count for a permalink path such as /blog/posts/demo/."""
    segment = quote(str(permalink).lstrip("/"), safe="/")
    return _request_count(code, segment, attempts=attempts, timeout=timeout, **kwargs)


def front_matter_value(text, key):
    match = re.match(r"^---\s*\n(.*?)\n---\s*(?:\n|$)", text or "", flags=re.S)
    if not match:
        return ""
    value_match = re.search(rf"^{re.escape(key)}:\s*(.+?)\s*$", match.group(1), flags=re.M | re.I)
    if not value_match:
        return ""
    return value_match.group(1).strip().strip('"').strip("'")


def collect_page_paths(content_dir, base_url):
    """Build the permalinks of posts under content/posts for per-post counting."""
    content_dir = Path(content_dir)
    if not content_dir.is_dir():
        return []
    base_path = urlsplit(base_url).path.rstrip("/")
    paths = set()
    for path in sorted(content_dir.glob("*.md")):
        if path.name.startswith("_"):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        slug = front_matter_value(text, "slug") or path.stem
        slug = slug.lower()
        paths.add(f"{base_path}/posts/{slug}/")
    return sorted(paths)


def write_total(path, total, pages=None):
    data_path = Path(path)
    data_path.parent.mkdir(exist_ok=True)
    payload = {"total": total}
    if pages:
        payload["pages"] = {key: pages[key] for key in sorted(pages)}
    data_path.write_text(json.dumps(payload) + "\n", encoding="utf-8")


def set_github_output(key, value):
    output_path = os.environ.get("GITHUB_OUTPUT")
    if not output_path:
        return
    with open(output_path, "a", encoding="utf-8") as handle:
        handle.write(f"{key}={value}\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", default=str(DEFAULT_CONFIG))
    parser.add_argument("--data", default=str(DEFAULT_DATA))
    parser.add_argument("--content-dir", default=str(DEFAULT_CONTENT_DIR))
    parser.add_argument("--attempts", type=int, default=3)
    parser.add_argument("--page-attempts", type=int, default=2)
    parser.add_argument("--timeout", type=int, default=20)
    args = parser.parse_args(argv)

    config_path = Path(args.config)
    try:
        config_text = config_path.read_text(encoding="utf-8")
    except OSError as exc:
        print(f"::warning::Cannot read {config_path}: {exc}; keeping the existing snapshot.")
        return 0
    code = parse_goatcounter_code(config_text)
    if not code:
        print("::notice::params.goatcounter.code is not set in hugo.yaml; keeping the existing snapshot.")
        return 0

    old_total = read_existing_total(args.data)
    old_pages = read_existing_pages(args.data)
    total = fetch_total(code, old_total=old_total, attempts=args.attempts, timeout=args.timeout)
    if total is None:
        set_github_output("changed", "false")
        return 0

    pages = dict(old_pages)
    pages_changed = False
    for permalink in collect_page_paths(args.content_dir, parse_base_url(config_text)):
        value = fetch_page_total(code, permalink, attempts=args.page_attempts, timeout=args.timeout)
        if value is None:
            continue
        if pages.get(permalink) != value:
            pages[permalink] = value
            pages_changed = True

    changed = old_total != total or pages_changed
    if changed or read_existing_total(args.data) is None:
        write_total(args.data, total, pages)
    set_github_output("changed", "true" if changed else "false")
    set_github_output("total", str(total))
    return 0


if __name__ == "__main__":
    sys.exit(main())
