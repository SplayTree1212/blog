#!/usr/bin/env python3
"""Turn a GitHub issue into a Hugo post.

Usage: python3 scripts/issue_to_post.py /path/to/event.json
       python3 scripts/issue_to_post.py --check-slug /path/to/event.json
The issue title becomes the post title, the body becomes Markdown, and the
publication time is taken when the workflow runs (Asia/Shanghai).
Optional header lines at the top of the issue body:
  slug: my-post          (lowercase letters, digits, hyphens; sets the URL)
  tags: 随笔, 技术
  summary: 一句话摘要

Once a post has been published, its URL slug is frozen: later edits keep the
existing slug even if the issue header asks for a different one, because
giscus comments match discussions by pathname. The generated front matter uses
single-line JSON strings so the standard library can read it back; avoid
rewriting it into YAML block scalars by hand. Other manually added front matter
keys are preserved across issue updates. Generated posts carry an issue: <number>
front matter marker so a renamed post is still found on later edits; --check-slug
re-checks the existing post after a rebase before the workflow pushes.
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
SLUG_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
MANAGED_FRONT_MATTER_KEYS = {"title", "date", "draft", "summary", "slug", "tags", "issue"}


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


def read_base_url(config_path=None):
    config = Path(config_path) if config_path is not None else Path("hugo.yaml")
    if config.exists():
        match = re.search(r"^baseURL:\s*[\"']?([^\"'\s]+)", config.read_text(encoding="utf-8"), flags=re.M)
        if match:
            base = match.group(1).strip()
            if base:
                return base.rstrip("/") + "/"
    return DEFAULT_BASE_URL


def build_post_url(base_url, slug, number):
    # Mirrors Hugo's default permalink layout: /posts/<slug>/. Hugo lowercases
    # the slug segment in the generated URL, so hand-edited slugs are lowercased
    # here as well. If permalinks or uglyURLs are ever configured in hugo.yaml,
    # update this helper as well.
    segment = str(slug or f"issue-{number}").lower()
    return base_url.rstrip("/") + "/posts/" + segment + "/"


def front_matter_block(text):
    match = re.match(r"^---\s*\n(.*?)\n---\s*(?:\n|$)", text, flags=re.S)
    return match.group(1) if match else ""


def front_matter_extra_lines(text):
    """Return raw top-level front matter blocks that the script does not manage."""
    block = front_matter_block(text)
    if not block:
        return []
    blocks = []
    current_key = None
    current_lines = []

    def flush():
        nonlocal current_key, current_lines
        if current_key is not None:
            while current_lines and not current_lines[-1].strip():
                current_lines.pop()
            if current_lines:
                blocks.append((current_key, current_lines))
        current_key = None
        current_lines = []

    for line in block.split("\n"):
        match = re.match(r"^([A-Za-z0-9_.-]+):(?:\s|$)", line)
        if match:
            flush()
            current_key = match.group(1).lower()
            current_lines = [line]
        elif line.startswith("#"):
            flush()
            blocks.append((None, [line]))
        elif current_key is not None:
            current_lines.append(line)
        elif line.strip():
            # Keep stray top-level content instead of dropping it silently.
            blocks.append((None, [line]))
    flush()
    out = []
    for key, lines in blocks:
        if key in MANAGED_FRONT_MATTER_KEYS:
            continue
        out.extend(lines)
    return out


def front_matter_value(text, key):
    block = front_matter_block(text)
    if not block:
        return ""
    value_match = re.search(rf"^{re.escape(key)}:\s*(.+?)\s*$", block, flags=re.M | re.I)
    if not value_match:
        return ""
    raw = value_match.group(1).strip()
    if raw.startswith('"'):
        quoted = re.match(r'^("(?:[^"\\]|\\.)*")', raw)
        if quoted:
            try:
                parsed = json.loads(quoted.group(1))
            except ValueError:
                parsed = None
            if isinstance(parsed, str):
                return parsed
        return raw.strip('"')
    if raw.startswith("'"):
        quoted = re.match(r"^'((?:[^']|'')*)'", raw)
        if quoted:
            return quoted.group(1).replace("''", "'")
        return raw.strip("'")
    return re.sub(r"\s+#.*$", "", raw).strip().strip('"').strip("'")


def slug_in_use(posts_dir, slug, current):
    target = slug.lower()
    for path in posts_dir.glob("*.md"):
        if path == current or path.name.startswith("_"):
            continue
        if path.stem.lower() == target:
            return path
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        existing = front_matter_value(text, "slug").strip()
        if existing and existing.lower() == target:
            return path
    return None


def choose_slug(meta, old, number, posts_dir, out_path):
    if old is not None:
        existing = front_matter_value(old, "slug").strip()
        if existing.lower() in ("null", "~"):
            existing = ""
        kept = existing or f"issue-{number}"
        if "slug" in meta:
            requested = meta.get("slug", "").strip()
            if requested.lower() != kept.lower():
                print(
                    f"::warning::Issue #{number}: slug changes are ignored after first publish "
                    f"(keeping {kept!r}); published URLs must stay stable for comments."
                )
        return existing

    raw_slug = meta.get("slug", "").strip().lower()
    if not raw_slug:
        return ""
    slug = raw_slug if SLUG_RE.fullmatch(raw_slug) else ""
    if not slug:
        print(f"::warning::Invalid slug {raw_slug!r} in issue #{number}; using issue-{number} as the URL slug.")
        return ""
    conflict = slug_in_use(posts_dir, slug, out_path)
    if conflict:
        print(f"::warning::Slug {slug!r} in issue #{number} conflicts with {conflict}; using issue-{number} as the URL slug.")
        return ""
    return slug


def load_issue(event_path):
    path = Path(event_path)
    try:
        event = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        sys.exit(f"issue_to_post.py: cannot read event JSON {path}: {exc}")
    issue = event.get("issue") if isinstance(event, dict) else None
    if not isinstance(issue, dict) or not isinstance(issue.get("number"), int):
        sys.exit(f"issue_to_post.py: {path} does not contain an issues event")
    return issue


def find_post_for_issue(posts_dir, number):
    """Locate the post generated for an issue.

    New posts carry an ``issue: <number>`` front matter marker, so a post that
    was renamed by hand is still found and updated instead of being duplicated.
    The legacy ``issue-<number>.md`` filename remains as a fallback.
    """
    legacy = posts_dir / f"issue-{number}.md"
    if legacy.exists():
        return legacy
    marker = str(number)
    for path in sorted(posts_dir.glob("*.md")):
        if path.name.startswith("_"):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except OSError:
            continue
        if front_matter_value(text, "issue").strip() == marker:
            return path
    return None


def verify_existing_slug(issue):
    """Confirm the post for an issue still has a unique slug; returns an exit code."""
    number = issue["number"]
    posts_dir = Path("content/posts")
    out_path = find_post_for_issue(posts_dir, number)
    if out_path is None:
        expected = posts_dir / f"issue-{number}.md"
        print(f"::error::Issue #{number}: post file for this issue is missing (expected {expected}); cannot verify its slug.")
        return 1
    old = out_path.read_text(encoding="utf-8")
    existing = front_matter_value(old, "slug").strip()
    if existing.lower() in ("null", "~"):
        existing = ""
    slug = existing or f"issue-{number}"
    conflict = slug_in_use(posts_dir, slug, out_path)
    if conflict:
        print(
            f"::error::Issue #{number}: slug {slug!r} now conflicts with {conflict} "
            "after rebase; refusing to push."
        )
        return 1
    return 0


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    if args and args[0] == "--check-slug":
        args = args[1:]
        event_path = args[0] if args else os.environ.get("GITHUB_EVENT_PATH")
        if not event_path:
            sys.exit("issue_to_post.py: missing event path argument or GITHUB_EVENT_PATH")
        sys.exit(verify_existing_slug(load_issue(event_path)))
    event_path = args[0] if args else os.environ.get("GITHUB_EVENT_PATH")
    if not event_path:
        sys.exit("issue_to_post.py: missing event path argument or GITHUB_EVENT_PATH")
    issue = load_issue(event_path)
    number = issue["number"]
    title = " ".join((issue.get("title") or "").split()) or f"无标题文章 {number}"
    meta, body_md = parse_body(issue.get("body") or "")

    posts_dir = Path("content/posts")
    posts_dir.mkdir(parents=True, exist_ok=True)
    found_path = find_post_for_issue(posts_dir, number)
    out_path = found_path if found_path is not None else posts_dir / f"issue-{number}.md"
    is_new = found_path is None
    old = out_path.read_text(encoding="utf-8") if not is_new else None

    slug = choose_slug(meta, old, number, posts_dir, out_path)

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
        f"issue: {number}",
    ]
    if summary:
        front.append(f"summary: {yq(summary)}")
    if slug:
        front.append(f"slug: {yq(slug)}")
    front.append(f"tags: {json.dumps(tags, ensure_ascii=False)}")
    if old:
        front.extend(front_matter_extra_lines(old))
    front.append("---")
    content = "\n".join(front) + "\n\n" + body_md

    changed = old != content
    if changed:
        out_path.write_text(content, encoding="utf-8")

    url = build_post_url(read_base_url(), slug, number)
    set_output(file=str(out_path), changed=str(changed).lower(), is_new=str(is_new).lower(), url=url, commit_message=f"post: {title} (#{number})")
    print(f"issue #{number}: new={is_new} changed={changed} -> {out_path} ({url})")


if __name__ == "__main__":
    main()
