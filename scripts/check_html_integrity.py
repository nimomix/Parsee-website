#!/usr/bin/env python3
"""Check HTML files for broken local links/images and missing alt text.

Verifies, for each given HTML file:
  - every <img src>, <link href>, and <script src> that points at a local
    file resolves to a file that actually exists on disk
  - every <a href> that points at a local file (optionally with a #fragment)
    resolves to a file that exists, and if it has a #fragment, that an
    element with that id exists in the target document
  - every <img> has an alt attribute at all (a hard error if missing);
    an empty alt="" is reported as informational only, since that's the
    correct pattern for decorative images

Usage:
    python3 scripts/check_html_integrity.py [file.html ...]

Exits non-zero if any broken reference or missing alt attribute is found.
"""

import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_FILES = ["index.html", "privacy.html"]

EXTERNAL_SCHEMES = {"http", "https", "mailto", "tel", "data", "javascript"}


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.imgs = []  # (tag_attrs, line)
        self.links = []  # (attr_name, value, line)
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        line = self.getpos()[0]
        if "id" in attrs and attrs["id"]:
            self.ids.add(attrs["id"])
        if tag == "img":
            self.imgs.append((attrs, line))
        elif tag == "a" and attrs.get("href"):
            self.links.append(("href", attrs["href"], line))
        elif tag == "link" and attrs.get("href"):
            self.links.append(("href", attrs["href"], line))
        elif tag == "script" and attrs.get("src"):
            self.links.append(("src", attrs["src"], line))


def parse_file(path):
    parser = PageParser()
    parser.feed(path.read_text(encoding="utf-8"))
    return parser


_parsed_cache = {}


def get_parsed(path):
    if path not in _parsed_cache:
        _parsed_cache[path] = parse_file(path)
    return _parsed_cache[path]


def is_local(value):
    scheme = urlsplit(value).scheme
    return scheme not in EXTERNAL_SCHEMES and not value.startswith("//")


def resolve_local_path(from_file, url_path):
    """Resolve a URL path from an HTML file, honoring root-relative ('/...') paths
    against the repo root instead of the filesystem root."""
    if url_path.startswith("/"):
        return (REPO_ROOT / url_path.lstrip("/")).resolve()
    return (from_file.parent / url_path).resolve()


def check_file(path, errors, warnings):
    parser = get_parsed(path)
    rel = path.relative_to(REPO_ROOT)

    for attrs, line in parser.imgs:
        src = attrs.get("src")
        if not src:
            errors.append(f"{rel}:{line}: <img> has no src attribute")
        elif is_local(src):
            target = resolve_local_path(path, urlsplit(src).path)
            if not target.is_file():
                errors.append(f"{rel}:{line}: broken image src '{src}' (no file at {target.relative_to(REPO_ROOT)})")

        if "alt" not in attrs:
            errors.append(f"{rel}:{line}: <img src=\"{src}\"> is missing an alt attribute")
        elif attrs["alt"] == "":
            warnings.append(f"{rel}:{line}: <img src=\"{src}\"> has empty alt=\"\" (fine if decorative, otherwise add a description)")

    for attr_name, href, line in parser.links:
        if not is_local(href):
            continue
        split = urlsplit(href)
        if split.path:
            target = resolve_local_path(path, split.path)
            if not target.is_file():
                errors.append(f"{rel}:{line}: broken {attr_name} '{href}' (no file at {target.relative_to(REPO_ROOT)})")
                continue
        else:
            target = path

        if split.fragment:
            if target.suffix == ".html":
                target_ids = get_parsed(target).ids
                if split.fragment not in target_ids:
                    errors.append(f"{rel}:{line}: dead internal link '{href}' (no id=\"{split.fragment}\" in {target.relative_to(REPO_ROOT)})")


def main(argv):
    files = [REPO_ROOT / f for f in (argv or DEFAULT_FILES)]
    errors = []
    warnings = []

    for path in files:
        if not path.is_file():
            errors.append(f"{path}: file not found")
            continue
        check_file(path, errors, warnings)

    for warning in warnings:
        print(f"WARN  {warning}")
    for error in errors:
        print(f"FAIL  {error}")

    if errors:
        print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
        return 1

    print(f"OK — {len(files)} file(s) checked, {len(warnings)} warning(s), no broken links/images/alt text")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
