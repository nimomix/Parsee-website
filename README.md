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

## HTML validation

`index.html` and `privacy.html` are checked with [html-validate](https://html-validate.org)
to catch structural errors (unclosed tags, missing `alt`, bad nesting) before deploy.

```sh
npm install     # one-time, dev only
npm run lint:html
```

Config lives in `.htmlvalidate.json`. The same check runs in CI on every push and pull
request (`.github/workflows/lint.yml`).

## Deploy

Push to `main`. GitHub Pages serves the root directory.

The site itself has no build step and no runtime dependencies — it ships as the plain
static files in the repo root. Node is used **only** for the dev-time HTML lint above and
is never part of what gets served.
