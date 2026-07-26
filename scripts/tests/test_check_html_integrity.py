"""Unit tests for scripts/check_html_integrity.py.

Run with:
    python3 -m unittest discover -s scripts/tests
"""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import check_html_integrity as chk  # noqa: E402


class TempRepo:
    """Creates a throwaway directory tree and points chk.REPO_ROOT at it for
    the duration of a test, so path-resolution logic can be exercised without
    touching the real repo."""

    def __init__(self):
        self._tmpdir = None
        self._orig_root = None

    def __enter__(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        self._orig_root = chk.REPO_ROOT
        chk.REPO_ROOT = Path(self._tmpdir.name).resolve()
        chk._parsed_cache.clear()
        return chk.REPO_ROOT

    def __exit__(self, *exc):
        chk.REPO_ROOT = self._orig_root
        chk._parsed_cache.clear()
        self._tmpdir.cleanup()


def write(root, rel_path, content):
    path = root / rel_path
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    return path


class ResolveLocalPathTests(unittest.TestCase):
    def test_relative_path_resolves_against_html_dir(self):
        with TempRepo() as root:
            html_path = write(root, "index.html", "")
            target = chk.resolve_local_path(html_path, "images/foo.png")
            self.assertEqual(target, (root / "images/foo.png").resolve())

    def test_root_relative_path_resolves_against_repo_root_not_filesystem_root(self):
        with TempRepo() as root:
            html_path = write(root, "sub/page.html", "")
            target = chk.resolve_local_path(html_path, "/images/foo.png")
            # Must resolve inside the repo root, not "/images/foo.png" on the
            # real filesystem (the pathlib absolute-join bug).
            self.assertEqual(target, (root / "images/foo.png").resolve())
            self.assertTrue(str(target).startswith(str(root)))


class CheckFileTests(unittest.TestCase):
    def run_check(self, root, rel_path):
        errors, warnings = [], []
        chk.check_file(root / rel_path, errors, warnings)
        return errors, warnings

    def test_valid_image_src_produces_no_errors(self):
        with TempRepo() as root:
            write(root, "images/foo.png", "fake-png-bytes")
            write(root, "index.html", '<img src="images/foo.png" alt="A foo">')
            errors, warnings = self.run_check(root, "index.html")
            self.assertEqual(errors, [])
            self.assertEqual(warnings, [])

    def test_broken_image_src_is_an_error(self):
        with TempRepo() as root:
            write(root, "index.html", '<img src="images/missing.png" alt="A foo">')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("broken image src", errors[0])
            self.assertIn("images/missing.png", errors[0])

    def test_root_relative_broken_image_src_reports_repo_root_target(self):
        # Regression test for the pathlib absolute-join bug: a root-relative
        # src like "/images/missing.png" must be reported against the repo
        # root, not silently mis-resolved against "/".
        with TempRepo() as root:
            write(root, "sub/page.html", '<img src="/images/missing.png" alt="A foo">')
            errors, _ = self.run_check(root, "sub/page.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("images/missing.png", errors[0])

    def test_root_relative_valid_image_src_resolves_correctly(self):
        with TempRepo() as root:
            write(root, "images/foo.png", "fake-png-bytes")
            write(root, "sub/page.html", '<img src="/images/foo.png" alt="A foo">')
            errors, warnings = self.run_check(root, "sub/page.html")
            self.assertEqual(errors, [])
            self.assertEqual(warnings, [])

    def test_missing_alt_attribute_is_an_error(self):
        with TempRepo() as root:
            write(root, "images/foo.png", "fake-png-bytes")
            write(root, "index.html", '<img src="images/foo.png">')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("missing an alt attribute", errors[0])

    def test_empty_alt_is_a_warning_not_an_error(self):
        with TempRepo() as root:
            write(root, "images/foo.png", "fake-png-bytes")
            write(root, "index.html", '<img src="images/foo.png" alt="">')
            errors, warnings = self.run_check(root, "index.html")
            self.assertEqual(errors, [])
            self.assertEqual(len(warnings), 1)
            self.assertIn("empty alt", warnings[0])

    def test_dead_internal_link_to_missing_file(self):
        with TempRepo() as root:
            write(root, "index.html", '<a href="missing.html">link</a>')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("broken href", errors[0])

    def test_dead_fragment_link_in_existing_file(self):
        with TempRepo() as root:
            write(root, "privacy.html", "<h1 id=\"real\">Hi</h1>")
            write(root, "index.html", '<a href="privacy.html#nonexistent">link</a>')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("dead internal link", errors[0])

    def test_valid_fragment_link_in_existing_file(self):
        with TempRepo() as root:
            write(root, "privacy.html", "<h1 id=\"real\">Hi</h1>")
            write(root, "index.html", '<a href="privacy.html#real">link</a>')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(errors, [])

    def test_external_and_special_scheme_links_are_skipped(self):
        with TempRepo() as root:
            write(
                root,
                "index.html",
                """
                <a href="https://example.com/nope">ext</a>
                <a href="mailto:hi@example.com">mail</a>
                <a href="tel:+1234567890">tel</a>
                <img src="data:image/png;base64,AAAA" alt="inline">
                """,
            )
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(errors, [])

    def test_broken_script_src_is_an_error(self):
        with TempRepo() as root:
            write(root, "index.html", '<script src="app.js"></script>')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("broken src", errors[0])

    def test_broken_link_href_is_an_error(self):
        with TempRepo() as root:
            write(root, "index.html", '<link rel="stylesheet" href="styles.css">')
            errors, _ = self.run_check(root, "index.html")
            self.assertEqual(len(errors), 1)
            self.assertIn("broken href", errors[0])


class MainTests(unittest.TestCase):
    def test_main_returns_nonzero_on_broken_reference(self):
        with TempRepo() as root:
            write(root, "index.html", '<img src="images/missing.png" alt="A foo">')
            self.assertEqual(chk.main(["index.html"]), 1)

    def test_main_returns_zero_when_clean(self):
        with TempRepo() as root:
            write(root, "images/foo.png", "fake-png-bytes")
            write(root, "index.html", '<img src="images/foo.png" alt="A foo">')
            self.assertEqual(chk.main(["index.html"]), 0)

    def test_main_reports_missing_file_as_error(self):
        with TempRepo():
            self.assertEqual(chk.main(["does-not-exist.html"]), 1)


if __name__ == "__main__":
    unittest.main()
