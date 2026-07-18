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

## Testing

A Playwright smoke test (`tests/smoke.spec.js`) checks `index.html` and
`privacy.html` for console errors, broken images, correct App Store / feedback
links, and that `.fade-in` sections become visible on scroll.

```sh
npm install
npx playwright install chromium
npm test
```
