#!/usr/bin/env python3
"""Link/asset integrity check for the Parsee marketing site.

Scans the HTML pages (and any local stylesheets they link) for internal
references — hrefs, img/script src, favicon links, and CSS url() assets —
and fails if any referenced file is missing on disk.

Zero dependencies: stdlib only, no Node, no build step. Matches the site's
"no external runtime dependencies" constraint.

Usage:
    python3 scripts/check-links.py

Exits 0 when every local reference resolves, 1 when any target is missing.
"""

import os
import re
import sys

# Repo root is the parent of this script's directory (scripts/..).
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Pages to scan. Add new HTML entry points here.
HTML_PAGES = ["index.html", "privacy.html"]

# href="..." / src="..." (single or double quoted).
HTML_REF_RE = re.compile(r'(?:href|src)\s*=\s*(["\'])(.*?)\1', re.IGNORECASE)
# url(...) in CSS — optional quotes, tolerant of whitespace.
CSS_URL_RE = re.compile(r'url\(\s*(["\']?)(.*?)\1\s*\)', re.IGNORECASE)

# Schemes / prefixes that point off-disk and shouldn't be checked for a file.
EXTERNAL_PREFIXES = ("http://", "https://", "//", "mailto:", "tel:", "data:", "javascript:")


def is_external(ref):
    return ref.startswith(EXTERNAL_PREFIXES)


def strip_ref(ref):
    """Drop fragment and query, return the bare path (or '' for anchors)."""
    ref = ref.split("#", 1)[0]
    ref = ref.split("?", 1)[0]
    return ref.strip()


def refs_in_file(path, pattern):
    """Yield (lineno, raw_ref) for every match of `pattern` in `path`."""
    with open(path, "r", encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, 1):
            for match in pattern.finditer(line):
                yield lineno, match.group(2)


def check_file(rel_path, pattern, missing, seen_css):
    """Check every reference in one file; queue any local CSS for scanning."""
    abs_path = os.path.join(ROOT, rel_path)
    base_dir = os.path.dirname(abs_path)

    for lineno, raw in refs_in_file(abs_path, pattern):
        if is_external(raw):
            continue
        target = strip_ref(raw)
        if not target:  # pure anchor (#about) or empty
            continue

        resolved = os.path.normpath(os.path.join(base_dir, target))
        if not os.path.exists(resolved):
            missing.append((rel_path, lineno, raw))
            continue

        # Recurse into locally-hosted stylesheets to catch font/image assets.
        if target.lower().endswith(".css"):
            css_rel = os.path.relpath(resolved, ROOT)
            if css_rel not in seen_css:
                seen_css.add(css_rel)
                check_file(css_rel, CSS_URL_RE, missing, seen_css)


def main():
    missing = []
    seen_css = set()

    for page in HTML_PAGES:
        page_abs = os.path.join(ROOT, page)
        if not os.path.exists(page_abs):
            print(f"error: page not found: {page}", file=sys.stderr)
            return 1
        check_file(page, HTML_REF_RE, missing, seen_css)

    scanned = len(HTML_PAGES) + len(seen_css)
    if missing:
        print(f"✗ {len(missing)} broken reference(s) found:\n")
        for rel_path, lineno, raw in missing:
            print(f"  {rel_path}:{lineno}  →  {raw}")
        print(f"\nScanned {scanned} file(s).")
        return 1

    print(f"✓ All local references resolve. Scanned {scanned} file(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
