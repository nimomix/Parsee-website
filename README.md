# parsee — marketing site

Public website for [Parsee](https://apps.apple.com/us/app/parsee-json-viewer/id6756983590), a JSON viewer for macOS.

Hosted via GitHub Pages at <https://nimomix.github.io/Parsee-website>.

## Layout

- `index.html` — landing page (hero + three feature acts + about + footer)
- `privacy.html` — privacy policy
- `styles.css` — single stylesheet (CSS custom properties, dark mode via `prefers-color-scheme`)
- `app.js` — minimal IntersectionObserver scroll-fade
- `images/` — screenshots, app icon, self-hosted Inter font
- `tools/optimize-images.sh` — regenerates `images/` from full-resolution masters
- `_archive/` — never-pushed prior drafts; reference only

## Images

Screenshots ship at 2400px wide as a WebP (what every current browser downloads,
via `<picture>`) plus a quantised PNG fallback. Every `<img>` carries its intrinsic
`width`/`height` so the browser reserves the box before the bytes arrive — without
that, each lazy-loaded shot pushes the copy below it down as it lands.

Never hand-edit the files in `images/`; re-export from the masters instead:

```sh
./tools/optimize-images.sh path/to/full-res-masters
```

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. No external runtime dependencies.
