# parsee — marketing site

Public website for [Parsee](https://apps.apple.com/us/app/parsee-json-viewer/id6756983590), a JSON viewer for macOS.

Hosted via GitHub Pages at <https://nimomix.github.io/Parsee-website>.

## Layout

- `index.html` — landing page (hero + three feature acts + about + footer)
- `privacy.html` — privacy policy
- `styles.css` — single stylesheet (CSS custom properties, dark mode via `prefers-color-scheme`)
- `app.js` — minimal IntersectionObserver scroll-fade
- `images/` — screenshots, app icon, self-hosted Inter font
- `_archive/` — never-pushed prior drafts; reference only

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

## Visual regression tests

`tests/visual.spec.js` uses Playwright to screenshot the landing page at a
desktop and a mobile width, each in light and dark `prefers-color-scheme`,
and compares against the committed baselines in
`tests/visual.spec.js-snapshots/`. This is dev tooling only — it doesn't ship
with the site.

```sh
npm install
npx playwright install chromium
npm run test:visual          # check for regressions
npm run test:visual:update   # intentional visual change: refresh baselines
```

Baselines are suffixed `-darwin` (font rendering is platform-specific) and are
only generated for macOS. There's no CI workflow yet — these tests run
locally only. If this ever runs on a non-macOS runner, generate a matching
set of `-linux` (or `-win32`) baselines there first, or the run will report
missing snapshots instead of diffs.
