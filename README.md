# parsee — marketing site

Public website for [Parsee](https://apps.apple.com/us/app/parsee-json-viewer/id6756983590), a JSON viewer for macOS.

Hosted via GitHub Pages at <https://nimomix.github.io/Parsee-website>.

## Layout

- `index.html` — landing page (hero + three feature acts + about + footer)
- `privacy.html` — privacy policy
- `styles.css` — single stylesheet (CSS custom properties, dark mode via `prefers-color-scheme`)
- `app.js` — minimal IntersectionObserver scroll-fade
- `images/` — screenshots, app icon, self-hosted Inter font
- `scripts/` — QA tooling (not deployed)
- `_archive/` — never-pushed prior drafts; reference only

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## QA: link checking

```sh
npm run check-links
```

`scripts/check-links.mjs` parses `index.html` and `privacy.html`, collects every
`href`/`src` on `a`/`img`/`link`/`script`/`source`, and verifies:

- **Local paths** exist on disk, aren't directories, and match on case — GitHub
  Pages serves from a case-sensitive filesystem, macOS does not, so a wrong-case
  `images/Hero.png` works locally and 404s in production.
- **`#anchor` links** resolve to a real `id`, both same-page and cross-page
  (`index.html#about`).
- **`mailto:` links** all point at exactly `parsee.json@gmail.com`, to catch typos
  in the support address.

External `http(s)` URLs are collected but not requested, so the check is offline
and deterministic. It exits non-zero and prints `page:line` plus the offending
tag for each failure.

Run it before pushing. CI runs the same command on every push and pull request to
`main` (`.github/workflows/link-check.yml`).

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No external runtime dependencies. Node is QA tooling only —
`package.json` has no dependencies and nothing needs `npm install`.
