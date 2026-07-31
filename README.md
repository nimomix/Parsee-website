# parsee — marketing site

Public website for [Parsee](https://apps.apple.com/us/app/parsee-json-viewer/id6756983590), a JSON viewer for macOS.

Hosted via GitHub Pages at <https://nimomix.github.io/Parsee-website>.

## Layout

- `index.html` — landing page (hero + three feature acts + about + footer)
- `privacy.html` — privacy policy
- `styles.css` — single stylesheet (CSS custom properties, dark mode via `prefers-color-scheme`)
- `app.js` — minimal IntersectionObserver scroll-fade
- `images/` — screenshots, app icon, self-hosted Inter font
- `scripts/` — dev-only checks; not served
- `_archive/` — never-pushed prior drafts; reference only

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Checks

Run before pushing. Catches broken image/script/stylesheet paths (including the
fonts referenced only from `styles.css`), wrong-case filenames that break on
GitHub Pages, dangling `#anchor` links, and typos in the support address.

```sh
./scripts/check-links.mjs             # exits non-zero and lists what's broken
node --test 'scripts/*.test.mjs'      # tests for the checker itself
```

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No external runtime dependencies — what's in the repo is what's
served. (The checks above run on Node, but nothing the site serves needs it.)
