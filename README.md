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
- `_archive/screenshots-fullres/` — full-resolution screenshot masters (2992px) and the 1024px icon

## Images

Screenshots ship as WebP sized to **2× their rendered width** — 2080px for full-width shots
(container is 1200px minus 2×80px padding = 1040px), 1620px for the `.support-shot`
(78% of that). Every `<img>` carries explicit `width`/`height` so the browser reserves the
box before the bytes land.

Re-exporting from a master in `_archive/screenshots-fullres/` (needs `brew install webp`):

```sh
cp _archive/screenshots-fullres/search.png /tmp/s.png
sips -Z 2080 /tmp/s.png                       # 1620 for support shots
cwebp -q 85 -m 6 -sharp_yuv /tmp/s.png -o images/search.webp
```

The app icon has two variants — `parsee-icon-192.png` (hero, 96px @2×) and
`parsee-icon-96.png` (footer 40px, privacy page-mark 48px). `og-image.jpg` is the
1200px Open Graph card; social scrapers get JPEG, not WebP.

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. No external runtime dependencies.
