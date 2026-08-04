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

## Mobile screenshot crops

A full macOS window scaled into a ~327px phone column is unreadable, so each proof-point
screenshot has a `-mobile.png` sibling: a cropped, zoomed region showing exactly what its
caption talks about. `index.html` serves them through `<picture>` with
`media="(max-width: 767px)"`, matching the `--side-pad` breakpoint in `styles.css`.

`services-menu.png` has no crop on purpose — the whole two-window frame is the point.

Regenerate one (no build step, `sips` and `pngquant` only):

```sh
sips -c <height> <width> --cropOffset <y> <x> images/shot.png --out /tmp/shot-mobile.png
pngquant --quality 70-96 --speed 1 --strip --force \
  --output images/shot-mobile.png /tmp/shot-mobile.png
```

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. No external runtime dependencies.
