#!/usr/bin/env python3
"""Turn a GitHub issue into a Hugo post.

Usage: python3 scripts/issue_to_post.py /path/to/event.json
The issue title becomes the post title, the body becomes Markdown, and the
publication time is taken when the workflow runs (Asia/Shanghai).
Optional header lines at the top of the issue body:
  slug: my-post          (lowercase letters, digits, hyphens; sets the URL)
  tags: 随笔, 技术
  summary: 一句话摘要
"""
import html
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

TZ = timezone(timedelta(hours=8))
DEFAULT_BASE_URL = "https://splaytree1212.github.io/blog/"


def set_output(**kwargs):
    path = os.environ.get("GITHUB_OUTPUT")
    if not path:
        return
    with open(path, "a", encoding="utf-8") as f:
        for key, value in kwargs.items():
            value = str(value)
            if "\n" in value or "\r" in value:
                delimiter = f"__END_OF_{key}__"
                while delimiter in value:
                    delimiter += "_"
                f.write(f"{key}<<{delimiter}\n{value}\n{delimiter}\n")
            else:
                f.write(f"{key}={value}\n")


def parse_body(body):
    lines = (body or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    meta = {}
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line:
            if meta:
                i += 1
                break
            i += 1
            continue
        match = re.match(r"^(slug|tags|summary)\s*[:：]\s*(.*)$", line, re.I)
        if not match:
            break
        meta[match.group(1).lower()] = match.group(2).strip()
        i += 1
    body_md = "\n".join(lines[i:]).strip("\n") + "\n"
    return meta, body_md


def split_list(value):
    items = []
    seen = set()
    for item in re.split(r"[,，、]", value):
        item = item.strip()
        if item and item not in seen:
            seen.add(item)
            items.append(item)
    return items


def plain_text(markdown):
    text = re.sub(r"```.*?```", " ", markdown, flags=re.S)
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"^\[[^\]]+\]:\s*\S+.*$", " ", text, flags=re.M)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\[([^\]]*)\]\[[^\]]*\]", r"\1", text)
    text = re.sub(r"<https?://[^>]+>", " ", text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"^[#>\-*+\s]+", "", text, flags=re.M)
    text = re.sub(r"[*_~]", "", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def yq(value):
    # A JSON string literal is also a valid YAML double-quoted scalar.
    return json.dumps(value, ensure_ascii=False)


def read_base_url():
    config = Path("hugo.yaml")
    if config.exists():
        match = re.search(r"^baseURL:\s*[\"']?([^\"'\s]+)", config.read_text(encoding="utf-8"), flags=re.M)
        if match:
            base = match.group(1).strip()
            if base:
                return base.rstrip("/") + "/"
    return DEFAULT_BASE_URL


def front_matter_value(text, key):
    match = re.match(r"^---\s*\n(.*?)\n---\s*(?:\n|$)", text, flags=re.S)
    if not match:
        return ""
    value_match = re.search(rf"^{re.escape(key)}:\s*(.+)$", match.group(1), flags=re.M)
    if not value_match:
        return ""
    return value_match.group(1).strip().strip('"').strip("'")


def slug_in_use(posts_dir, slug, current):
    for path in posts_dir.glob("*.md"):
        if path == current:
            continue
        if path.stem == slug:
            return path
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        match = re.match(r"^---\s*\n(.*?)\n---", text, flags=re.S)
        if match and re.search(r"^slug:\s*[\"']?" + re.escape(slug) + r"[\"']?\s*$", match.group(1), flags=re.M):
            return path
    return None


def main():
    event_path = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("GITHUB_EVENT_PATH")
    event = json.loads(Path(event_path).read_text(encoding="utf-8"))
    issue = event["issue"]
    number = issue["number"]
    title = " ".join((issue.get("title") or "").split()) or f"无标题文章 {number}"
    meta, body_md = parse_body(issue.get("body") or "")

    posts_dir = Path("content/posts")
    out_path = posts_dir / f"issue-{number}.md"
    posts_dir.mkdir(parents=True, exist_ok=True)
    is_new = not out_path.exists()
    old = out_path.read_text(encoding="utf-8") if not is_new else None

    if "slug" in meta:
        raw_slug = meta.get("slug", "").strip().lower()
    elif old:
        raw_slug = front_matter_value(old, "slug").strip().lower()
    else:
        raw_slug = ""
    slug = raw_slug
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
        slug = ""
    if raw_slug and not slug:
        print(f"::warning::Invalid slug {raw_slug!r} in issue #{number}; using issue-{number} as the URL slug.")
    if slug:
        conflict = slug_in_use(posts_dir, slug, out_path)
        if conflict:
            print(f"::warning::Slug {slug!r} in issue #{number} conflicts with {conflict}; using issue-{number} as the URL slug.")
            slug = ""

    tags = split_list(meta.get("tags", ""))
    summary = meta.get("summary", "").strip()
    if not summary:
        plain = plain_text(body_md)
        summary = plain[:80] + ("…" if len(plain) > 80 else "")

    date = front_matter_value(old, "date") if old else ""
    if not date:
        date = datetime.now(TZ).replace(microsecond=0).isoformat()

    front = [
        "---",
        f"title: {yq(title)}",
        f"date: {date}",
        "draft: false",
    ]
    if summary:
        front.append(f"summary: {yq(summary)}")
    if slug:
        front.append(f"slug: {yq(slug)}")
    front.append(f"tags: {json.dumps(tags, ensure_ascii=False)}")
    front.append("---")
    content = "\n".join(front) + "\n\n" + body_md

    changed = old != content
    if changed:
        out_path.write_text(content, encoding="utf-8")

    url = read_base_url() + "posts/" + (slug or f"issue-{number}") + "/"
    set_output(file=str(out_path), changed=str(changed).lower(), is_new=str(is_new).lower(), url=url, commit_message=f"post: {title} (#{number})")
    print(f"issue #{number}: new={is_new} changed={changed} -> {out_path} ({url})")


if __name__ == "__main__":
    main()
