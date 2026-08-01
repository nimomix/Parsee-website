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
- `_staged/` — copy written but not yet published; pasted in when it goes live (see Analytics)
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
4. In the same commit, publish the **This website** section of `privacy.html`: replace the
   single-line `<!-- ANALYTICS GO-LIVE ... -->` comment (between *Opting out* and *Children*)
   with the contents of `_staged/this-website.html`, delete that staged file, and bump the
   page's **Last updated** date. It is a whole-line paste — nothing to edit by hand, so no
   internal note can end up rendered on the policy. Until analytics actually run, the policy
   must not claim they do.
5. Run the test matrix below, **then** push. Nothing in `analytics.js` past the token check has
   ever run in production, so the token commit is its first execution — exercise it locally first.
6. After pushing, confirm a page view lands on the dashboard within a minute or two

### Go-live test matrix

Every gate is exercisable before the token is committed: `analytics.js` reads its token from
`data-token` on its own `<script>` tag and its hostname allowlist from `data-allow-host`,
each falling back to the constant in the file. Neither attribute is in the committed HTML.

Serve locally (`python3 -m http.server 8000`) and watch the **Network** tab in DevTools,
filtered to `cloudflareinsights`:

| # | Setup | Expected |
|---|---|---|
| a | `<script src="analytics.js" data-token="test" data-allow-host="localhost" defer>` on `http://localhost:8000`, DNT/GPC off | request to `static.cloudflareinsights.com/beacon.min.js` **is** made (the fake token is rejected server-side; this checks injection, not reporting) |
| b | same tag, with DNT enabled (Firefox `privacy.donottrackheader.enabled`) and again with GPC enabled (`privacy.globalprivacycontrol.enabled`) | **zero** requests to `static.cloudflareinsights.com` |
| c | committed HTML as-is (no `data-*` attributes), on `http://localhost:8000` **and** on `http://<LAN-IP>:8000` from a phone | **zero** requests to `static.cloudflareinsights.com` |

Revert the temporary `data-*` attributes, then commit the token. After pushing, case (a) repeats
for real: load `https://nimomix.github.io/Parsee-website` with DNT off and confirm the request
returns 200 and the view appears on the Cloudflare dashboard.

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

The loader only fires on the one production hostname, `nimomix.github.io` — an allowlist, not a
blocklist, because `python3 -m http.server` binds `0.0.0.0` and local preview is therefore also
reachable as `0.0.0.0`, `[::1]` and the machine's LAN IP (which is how the mobile layout gets
checked). Anything else, including every one of those, is silently skipped. The beacon is also
skipped when the browser sends Do Not Track (`navigator.doNotTrack`, `window.doNotTrack` or the
legacy `navigator.msDoNotTrack`) or Global Privacy Control.

**Not covered: scroll depth through the three acts.** The original ticket asked for arrivals,
referrers *and* how far down the three acts visitors scroll; the first two are delivered here and
the third is not. Cloudflare Web Analytics has no custom-event API, so per-section engagement
needs an events-capable provider (GoatCounter's free tier does support custom paths/events, at
the cost of running a second provider). Tracked separately on DevBoard as `parsee-web-062`.

## Deploy

Push to `main`. GitHub Pages serves the root directory.

No build step. No Node. The only external runtime dependency is the Cloudflare analytics
beacon described above, and the site works fine without it.
