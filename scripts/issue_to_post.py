#!/usr/bin/env python3
"""Turn a GitHub issue into a Hugo post.

Usage: python3 scripts/issue_to_post.py /path/to/event.json
The issue title becomes the post title, the body becomes Markdown, and the
publication time is taken when the workflow runs (Asia/Shanghai).
Optional header lines at the top of the issue body:
  slug: my-post          (lowercase letters, digits, hyphens; sets the URL)
  tags: 随笔, 技术
  categories: 博客
  summary: 一句话摘要
"""
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

TZ = timezone(timedelta(hours=8))


def set_output(**kwargs):
    path = os.environ.get("GITHUB_OUTPUT")
    if not path:
        return
    with open(path, "a", encoding="utf-8") as f:
        for key, value in kwargs.items():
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
        match = re.match(r"^(slug|tags|categories|summary)\s*[:：]\s*(.*)$", line, re.I)
        if not match:
            break
        meta[match.group(1).lower()] = match.group(2).strip()
        i += 1
    body_md = "\n".join(lines[i:]).strip("\n") + "\n"
    return meta, body_md


def split_list(value):
    return [item.strip() for item in re.split(r"[,，、]", value) if item.strip()]


def plain_text(markdown):
    text = re.sub(r"```.*?```", " ", markdown, flags=re.S)
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"^[#>\-*+\s]+", "", text, flags=re.M)
    text = re.sub(r"[*_~]", "", text)
    return re.sub(r"\s+", " ", text).strip()


def yq(value):
    # A JSON string literal is also a valid YAML double-quoted scalar.
    return json.dumps(value, ensure_ascii=False)


def main():
    event_path = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("GITHUB_EVENT_PATH")
    event = json.loads(Path(event_path).read_text(encoding="utf-8"))
    issue = event["issue"]
    number = issue["number"]
    title = (issue.get("title") or "").strip() or f"无标题文章 {number}"
    meta, body_md = parse_body(issue.get("body") or "")

    slug = meta.get("slug", "").strip().lower()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
        slug = ""
    tags = split_list(meta.get("tags", ""))
    categories = split_list(meta.get("categories", "")) or ["博客"]
    summary = meta.get("summary", "").strip()
    if not summary:
        plain = plain_text(body_md)
        summary = plain[:80] + ("…" if len(plain) > 80 else "")

    out_path = Path("content/posts") / f"issue-{number}.md"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    is_new = not out_path.exists()
    old = out_path.read_text(encoding="utf-8") if not is_new else None

    date = ""
    if old:
        match = re.search(r"^date:\s*(.+)$", old, flags=re.M)
        if match:
            date = match.group(1).strip().strip('"').strip("'")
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
    front.append(f"categories: {json.dumps(categories, ensure_ascii=False)}")
    front.append("---")
    content = "\n".join(front) + "\n\n" + body_md

    changed = old != content
    if changed:
        out_path.write_text(content, encoding="utf-8")

    url = "https://splaytree1212.github.io/blog/posts/" + (slug or f"issue-{number}") + "/"
    set_output(file=str(out_path), changed=str(changed).lower(), is_new=str(is_new).lower(), url=url, commit_message=f"post: {title} (#{number})")
    print(f"issue #{number}: new={is_new} changed={changed} -> {out_path} ({url})")


if __name__ == "__main__":
    main()
