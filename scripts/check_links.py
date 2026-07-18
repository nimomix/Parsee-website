#!/usr/bin/env python3
"""Link/asset integrity check for the static site.

Verifies that every internal <a href> and <img src> in index.html and
privacy.html resolves to a real file (and, for in-page anchors, a real
element id). Also flags any images/ file that nothing on the site
references.

Usage: python3 scripts/check_links.py
Exit code is non-zero if any problem is found.
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ["index.html", "privacy.html"]
ASSET_SCAN_FILES = ["index.html", "privacy.html", "styles.css", "app.js"]
IMAGES_DIR = ROOT / "images"

EXTERNAL_PREFIXES = ("http://", "https://", "mailto:", "tel:")


class LinkCollector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []  # (tag, attr, value, line)
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs and attrs["id"]:
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("href"):
            self.links.append((tag, "href", attrs["href"], self.getpos()[0]))
        elif tag == "img" and attrs.get("src"):
            self.links.append((tag, "src", attrs["src"], self.getpos()[0]))

    # HTMLParser treats void elements like <img> via handle_starttag already,
    # but some markup may use self-closing style; handle that too.
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)


def parse_page(name):
    text = (ROOT / name).read_text(encoding="utf-8")
    collector = LinkCollector()
    collector.feed(text)
    return collector


def check_reference(source_page, tag, attr, value, line, pages_ids, problems):
    if value.startswith(EXTERNAL_PREFIXES):
        return

    if value.startswith("#"):
        anchor = value[1:]
        if anchor and anchor not in pages_ids[source_page]:
            problems.append(
                f"{source_page}:{line}: <{tag} {attr}=\"{value}\"> — "
                f"no id=\"{anchor}\" found in {source_page}"
            )
        return

    path_part, _, fragment = value.partition("#")
    target_path = ROOT / path_part
    if not target_path.is_file():
        problems.append(
            f"{source_page}:{line}: <{tag} {attr}=\"{value}\"> — "
            f"target file '{path_part}' does not exist"
        )
        return

    if fragment:
        if path_part in pages_ids:
            target_ids = pages_ids[path_part]
        elif target_path.suffix == ".html":
            target_ids = parse_page(path_part).ids
        else:
            target_ids = set()
        if fragment not in target_ids:
            problems.append(
                f"{source_page}:{line}: <{tag} {attr}=\"{value}\"> — "
                f"no id=\"{fragment}\" found in {path_part}"
            )


def find_orphaned_images(problems):
    referenced = set()
    pattern = re.compile(r"""images/[^\s"'()]+""")
    for name in ASSET_SCAN_FILES:
        text = (ROOT / name).read_text(encoding="utf-8")
        for match in pattern.findall(text):
            referenced.add(match.rstrip("/"))

    all_images = sorted(
        str(p.relative_to(ROOT)) for p in IMAGES_DIR.rglob("*") if p.is_file()
    )
    orphans = [img for img in all_images if img not in referenced]
    for orphan in orphans:
        problems.append(f"orphaned asset: {orphan} is not referenced by {', '.join(ASSET_SCAN_FILES)}")


def main():
    problems = []
    collectors = {name: parse_page(name) for name in PAGES}
    pages_ids = {name: c.ids for name, c in collectors.items()}

    for name in PAGES:
        for tag, attr, value, line in collectors[name].links:
            check_reference(name, tag, attr, value, line, pages_ids, problems)

    find_orphaned_images(problems)

    if problems:
        print(f"Found {len(problems)} problem(s):\n")
        for problem in problems:
            print(f"  - {problem}")
        return 1

    print("OK — all internal links and image references resolve, no orphaned assets.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
