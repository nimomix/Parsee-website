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

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. No external runtime dependencies.

`_archive/` is excluded from the deploy because its name is underscore-prefixed, which
GitHub Pages' default Jekyll build ignores — as long as no `.nojekyll` file is added.
`scripts/check-archive-excluded.sh` checks that `index.html`/`privacy.html` never link into
`_archive/` and that `.nojekyll` stays absent; it runs in CI on every push/PR to `main`
(`.github/workflows/check-archive.yml`).
