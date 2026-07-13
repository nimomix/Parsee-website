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

## Tests / CI

Node is used for CI checks only — the site itself ships no build step and no
runtime dependencies. On every push/PR to `main`, `.github/workflows/ci.yml` runs:

```sh
npm run check:links   # static link/anchor/asset check across the HTML pages
npm test              # app.js unit tests (node:test, no dependencies)
npm run ci            # both, as CI runs them
```

All checks use only the Node standard library (no `npm install` needed).

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No external runtime dependencies. Node is dev/CI tooling only.
