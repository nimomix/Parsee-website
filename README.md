# parsee — marketing site

Public website for [Parsee](https://apps.apple.com/us/app/parsee-json-viewer/id6756983590), a JSON viewer for macOS.

Hosted via GitHub Pages at <https://nimomix.github.io/Parsee-website>.

## Layout

- `index.html` — landing page (hero + three feature acts + about + footer)
- `privacy.html` — privacy policy
- `styles.css` — single stylesheet (CSS custom properties, dark mode via `prefers-color-scheme`)
- `app.js` — minimal IntersectionObserver scroll-fade
- `images/` — screenshots, app icon, self-hosted Inter font
- `sitemap.xml` — the two public URLs; submit in Search Console
- `robots.txt` — allow-all + `Sitemap:`. Inert on a project site (crawlers only read
  robots.txt from the origin root, which is the separate `nimomix.github.io` repo).
  Kept correct in case the site moves to a custom domain. Read the file before adding
  rules to it — they will not do what you expect.
- `_archive/`, `docs/` — kept locally only, gitignored. Both were tracked until
  2026-08-01; `docs/` was live at `/Parsee-website/docs/superpowers/...` as
  `text/markdown`, exposing the internal plan and spec. Earlier revisions are still in
  git history.

Crawl/index control on this site is "don't commit it": not committing makes the URL
404, which is both the block and the correct deindex signal. `Disallow` cannot do this
job here.

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Checks

Verify every internal link and asset reference resolves before deploying:

```sh
python3 scripts/check-links.py
```

It scans `index.html`/`privacy.html` (and any local stylesheet they link) for
hrefs, `img`/`script` src, favicons, and CSS `url()` assets under `images/` and
`fonts/`, and exits non-zero if any target file is missing. Stdlib only — no Node.

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. No external runtime dependencies.

## Tests

`app.js` has a smoke test using Node's built-in test runner (no npm dependencies):

```sh
node --test
```
