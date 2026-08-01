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
//   3. Copy the site token from "Manage site" and paste it below.
//   4. In the SAME commit, publish the "This website" section of privacy.html
//      (staged there inside an HTML comment) and bump its "Last updated" date,
//      so the policy never describes collection that is not happening.
// The token is public by design — Cloudflare's own snippet puts it in page
// HTML — so it is safe to commit. It is not a secret.
//
// Until the token is set this file loads nothing and makes no request.

(function () {
  const SITE_TOKEN = ''; // ← paste the Cloudflare Web Analytics site token here

  if (!SITE_TOKEN) return;

  // Honour Do Not Track / Global Privacy Control, even though the beacon
  // stores nothing on the device. Consistent with the app's privacy posture.
  // '1' is the modern value; old Firefox reported 'yes'.
  const dnt = navigator.doNotTrack || window.doNotTrack;
  if (dnt === '1' || dnt === 'yes' || navigator.globalPrivacyControl) return;

  // Local preview (README: python3 -m http.server 8000) must not skew stats.
  const host = location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) return;

  // Cloudflare's documented snippet, injected rather than inlined so the
  // token lives in exactly one place. Same classic script the vendor ships:
  // the beacon reads its config from document.currentScript, which is set for
  // dynamically inserted classic scripts (it is null only inside modules), so
  // an injected tag is found the same way an inline one is. A script inserted
  // this way is async by default, matching the vendor snippet's defer.
  const beacon = document.createElement('script');
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: SITE_TOKEN }));
  document.head.appendChild(beacon);
})();
