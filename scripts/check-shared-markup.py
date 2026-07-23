#!/usr/bin/env python3
"""Catch copy-paste drift between index.html and privacy.html.

Compares the <footer> markup shared by both pages, and cross-checks every
mailto: contact address, so an edit to one page's footer/contact info that
isn't mirrored in the other page fails the check instead of shipping silently.

Usage: python3 scripts/check-shared-markup.py
Exit code 0 = in sync, 1 = drift detected (or a required block is missing).
"""

import difflib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
PRIVACY = ROOT / "privacy.html"

# Known, intentional per-page differences inside the footer markup.
# Applied to privacy.html's footer before comparing, so only unexpected
# drift is reported.
ALLOWED_REPLACEMENTS = [
    ('href="index.html#about"', 'href="#about"'),
]


def extract(tag, text, label):
    match = re.search(rf"<{tag}\b.*?</{tag}>", text, re.DOTALL)
    if not match:
        sys.exit(f"error: no <{tag}> block found in {label}")
    return match.group(0)


def normalize(html):
    # Collapse whitespace so formatting-only edits don't count as drift.
    return re.sub(r"\s+", " ", html).strip()


def as_lines(html):
    # One tag/text-run per line, purely so a unified diff reads as more
    # than a single giant line.
    return re.sub(r">\s*<", ">\n<", html).splitlines()


def mailto_addresses(text):
    return sorted(set(re.findall(r'mailto:([^"?\s]+)', text)))


def main():
    index_html = INDEX.read_text()
    privacy_html = PRIVACY.read_text()

    index_footer = extract("footer", index_html, "index.html")
    privacy_footer = extract("footer", privacy_html, "privacy.html")

    normalized_privacy_footer = privacy_footer
    for old, new in ALLOWED_REPLACEMENTS:
        normalized_privacy_footer = normalized_privacy_footer.replace(old, new)

    failures = []

    if normalize(index_footer) != normalize(normalized_privacy_footer):
        diff = "\n".join(
            difflib.unified_diff(
                as_lines(normalize(index_footer)),
                as_lines(normalize(normalized_privacy_footer)),
                fromfile="index.html <footer>",
                tofile="privacy.html <footer> (normalized)",
                lineterm="",
            )
        )
        failures.append(f"footer markup has drifted between index.html and privacy.html:\n{diff}")

    index_emails = mailto_addresses(index_html)
    privacy_emails = mailto_addresses(privacy_html)
    all_emails = sorted(set(index_emails) | set(privacy_emails))
    if len(all_emails) > 1:
        failures.append(
            "inconsistent contact email addresses across pages: "
            f"{all_emails} (index.html: {index_emails}, privacy.html: {privacy_emails})"
        )

    if failures:
        print("\n\n".join(failures), file=sys.stderr)
        return 1

    print("OK: footer and contact markup are consistent between index.html and privacy.html")
    return 0


if __name__ == "__main__":
    sys.exit(main())
