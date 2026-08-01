// Parsee marketing site — privacy-respecting visitor analytics.
//
// Cloudflare Web Analytics: cookieless, no localStorage/sessionStorage, no
// fingerprinting, and visitor IPs are discarded at the edge rather than
// stored. Free on every Cloudflare plan, and works on GitHub Pages even
// though the site is not proxied through Cloudflare.
//
// SETUP (once, needs Nimo's Cloudflare account — DevBoard parsee-web-059):
//   1. dash.cloudflare.com → Analytics & Logs → Web Analytics → "Add a site"
//   2. Hostname: nimomix.github.io
//   3. Copy the site token from "Manage site" and paste it into SITE_TOKEN below.
//   4. In the SAME commit, publish the "This website" section of privacy.html:
//      replace the single-line "ANALYTICS GO-LIVE" comment with the contents
//      of _staged/this-website.html, delete that staged file, and bump the
//      page's "Last updated" date — so the policy never describes collection
//      that is not happening.
//   5. Run the three-case test matrix in README → Analytics *before* pushing.
// The token is public by design — Cloudflare's own snippet puts it in page
// HTML — so it is safe to commit. It is not a secret.
//
// Until the token is set this file loads nothing and makes no request.
//
// TESTING WITHOUT COMMITTING A TOKEN: both gated inputs can be overridden from
// the <script> tag, so every branch below is executable before go-live —
//   <script src="analytics.js" data-token="test" data-allow-host="localhost" defer></script>
// Neither attribute appears in the committed HTML; production reads the
// constants below.

(function () {
  const SITE_TOKEN = ''; // ← paste the Cloudflare Web Analytics site token here
  const PROD_HOST = 'nimomix.github.io';

  // `defer`red classic external scripts have currentScript set while they run;
  // the querySelector is a belt-and-braces fallback.
  const tag = document.currentScript || document.querySelector('script[src$="analytics.js"]');
  const token = (((tag && tag.dataset.token) || SITE_TOKEN) + '').trim();
  const allowedHost = (tag && tag.dataset.allowHost) || PROD_HOST;

  if (!token) return;

  // Honour Do Not Track / Global Privacy Control, even though the beacon
  // stores nothing on the device. Consistent with the app's privacy posture,
  // and privacy.html states this promise unconditionally, so cover the legacy
  // spellings too: '1' is the modern value, old Firefox reported 'yes', and
  // IE11/legacy Edge exposed it as navigator.msDoNotTrack.
  const dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
  if (dnt === '1' || dnt === 'yes' || navigator.globalPrivacyControl) return;

  // Allowlist the one production hostname rather than blocking known local
  // ones: `python3 -m http.server` binds 0.0.0.0, so local preview is also
  // reachable as 0.0.0.0, [::1] and the LAN IP (which is how the mobile layout
  // gets checked) — a blocklist would miss those and skew the very numbers
  // this beacon exists to produce. It also self-protects against forks.
  if (location.hostname !== allowedHost) return;

  // Cloudflare's documented snippet, injected rather than inlined so the
  // token lives in exactly one place. Same classic script the vendor ships:
  // the beacon reads its config from its own document.currentScript, which is
  // set for dynamically inserted classic scripts (it is null only inside
  // modules), so an injected tag is found the same way an inline one is. A
  // script inserted this way is async by default, matching the vendor
  // snippet's defer.
  const beacon = document.createElement('script');
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: token }));
  document.head.appendChild(beacon);
})();
