# parsee — marketing site

Public website for [Parsee](https://apps.apple.com/us/app/parsee-json-viewer/id6756983590), a JSON viewer for macOS.

Hosted via GitHub Pages at <https://nimomix.github.io/Parsee-website>.

## Layout

- `index.html` — landing page (hero + three feature acts + about + footer)
- `privacy.html` — privacy policy
- `styles.css` — single stylesheet (CSS custom properties, dark mode via `prefers-color-scheme`)
- `app.js` — minimal IntersectionObserver scroll-fade
- `analytics.js` — Cloudflare Web Analytics loader (see below); loaded by both pages
- `images/` — screenshots, app icon, self-hosted Inter font
- `_archive/` — never-pushed prior drafts; reference only

## Local preview

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Analytics

Visitor analytics use [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/):
free on every plan, cookieless, no fingerprinting, IPs discarded at the edge. It works on
GitHub Pages even though the site is not proxied through Cloudflare. Disclosed to visitors
in `privacy.html` under "This website" — published in the same commit that enables the beacon
(see below).

`analytics.js` ships with an empty site token, so **it is inert until the token is set** —
no script is loaded, no request is made, and nothing is collected. Turning it on needs a
Cloudflare account, so it is a manual step (tracked on DevBoard as `parsee-web-059`):

1. [dash.cloudflare.com](https://dash.cloudflare.com/) → Analytics & Logs → Web Analytics → **Add a site**
2. Hostname: `nimomix.github.io`
3. Copy the site token from **Manage site** into `SITE_TOKEN` at the top of `analytics.js`
4. In the same commit, publish the **This website** section of `privacy.html`: it is staged
   there inside an HTML comment — delete the two comment markers and bump the page's
   **Last updated** date. Until analytics actually run, the policy must not claim they do.
5. Push; confirm a page view lands on the dashboard within a minute or two

The site token is public by design — Cloudflare's own snippet puts it in page HTML — so it
belongs in the repo. It is not a secret.

`analytics.js` injects the same classic script Cloudflare documents (async by virtue of being
injected, which matches the vendor snippet's `defer`). The beacon reads its token from
`document.currentScript`, which is set for dynamically inserted classic scripts. Do not give
the injected tag `type="module"` — that would null out `currentScript` and add a cross-origin
CORS requirement.

The dashboard covers the metrics this site was instrumented for: weekly uniques (Visits),
Referrers, and mobile share (Device type). Beacon data is unsampled for 7 days and available
for 6 months.

The loader skips the beacon entirely on `localhost`/`127.0.0.1` (so local preview does not
skew stats) and when the browser sends Do Not Track or Global Privacy Control.

Not covered: scroll depth through the three acts. Cloudflare Web Analytics has no custom-event
API, so per-section engagement would need an events-capable provider.

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. The only external runtime dependency is the Cloudflare analytics
beacon described above, and the site works fine without it.
