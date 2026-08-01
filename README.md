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
- `tests/` — checks run with Node's built-in test runner; no dependencies

## Tests

```sh
npm test          # or: node --test tests/*.test.mjs
```

`tests/head-tags.test.mjs` asserts the `<head>` contract of both pages: charset,
viewport, title, description, the light/dark `theme-color` pair, index.html's
Open Graph card, and privacy.html's `robots` directive. The `og:image` check
resolves the URL against the Pages base derived from the git remote, so renaming
the repo fails the test instead of silently breaking the social preview.

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No external runtime dependencies. Node is only needed to run the
tests; nothing that ships to visitors depends on it.
