// Tests for the link checker. Plain Node, no dependencies.
//
//   node --test 'scripts/*.test.mjs'
//
// Each case builds a throwaway mini-site in a temp directory that mirrors the
// real one (same ids, same support address, same asset names) and asserts the
// exit code and the failure text.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  collectIds,
  extractCssLinks,
  extractLinks,
  run,
} from './check-links.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Builds a temp site from { relativePath: contents }; '' writes an empty file
// (enough for assets, which are only checked for existence).
function buildSite(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'parsee-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [rel, contents] of Object.entries(files)) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, contents);
  }
  return root;
}

function check(root, pages = ['index.html']) {
  const lines = [];
  const out = { log: (m) => lines.push(m), error: (m) => lines.push(m) };
  return { code: run({ root, pages, out }), output: lines.join('\n') };
}

// A page shaped like the real index.html: the four real section ids, the real
// stylesheet/script/icon assets, and the real support address.
function indexHtml(body = '') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Parsee — The JSON viewer for macOS</title>
  <link rel="icon" href="favicon.ico" sizes="any">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="hero">
    <img class="hero-icon" src="images/parsee-icon.png" alt="" width="96" height="96">
    <p class="hero-tagline">Parse. See. Understand.</p>
  </header>
  <section class="act" id="open-anywhere"><h2>Open. From anywhere.</h2></section>
  <section class="act" id="find-filter-focus"><h2>Find. Filter. Focus.</h2></section>
  <section class="act" id="analyze-compare-ask"><h2>Analyze. Compare. Ask.</h2></section>
  <section class="about" id="about">
    <a class="feedback-btn" href="mailto:parsee.json@gmail.com?subject=Parsee%20feedback">Send feedback</a>
  </section>
${body}
  <script src="app.js" defer></script>
</body>
</html>`;
}

// A stylesheet shaped like the real one: self-hosted Inter, CSS-only refs.
function stylesCss(fontFile = 'Inter-SemiBold.woff2') {
  return `/* Parsee marketing site — vanilla CSS, no build step. */
@font-face {
  font-family: 'Inter';
  font-weight: 600;
  src: url('images/fonts/${fontFile}') format('woff2');
}`;
}

const BASE_ASSETS = {
  'favicon.ico': '',
  'app.js': '',
  'images/parsee-icon.png': '',
  'images/fonts/Inter-SemiBold.woff2': '',
};

// ------------------------------------------------------------- the real site

test('passes on the real site', () => {
  const { code, output } = check(REPO_ROOT, ['index.html', 'privacy.html']);
  assert.equal(code, 0, output);
  assert.match(output, /^✓/);
});

test('runs as an executable and exits 0 on the real site', { skip: process.platform === 'win32' }, () => {
  const script = join(REPO_ROOT, 'scripts', 'check-links.mjs');
  const result = spawnSync(script, { cwd: REPO_ROOT, encoding: 'utf8' });

  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^✓/);
});

test('follows the real stylesheet, so the Inter fonts are actually checked', () => {
  const { output } = check(REPO_ROOT, ['index.html', 'privacy.html']);
  assert.match(output, /styles\.css/, 'styles.css should be listed as scanned');

  const css = readFileSync(join(REPO_ROOT, 'styles.css'), 'utf8');
  const fonts = extractCssLinks('styles.css', css)
    .filter((l) => l.type === 'local')
    .map((l) => l.path);

  assert.deepEqual(fonts, [
    'images/fonts/Inter-Regular.woff2',
    'images/fonts/Inter-Medium.woff2',
    'images/fonts/Inter-SemiBold.woff2',
    'images/fonts/Inter-Bold.woff2',
  ]);
  for (const font of fonts) {
    assert.ok(existsSync(join(REPO_ROOT, font)), `${font} should exist`);
  }
});

// ------------------------------------------------------------ local  assets

test('fails on a missing image', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml(
      '  <img class="screenshot" src="images/hero.png" alt="Parsee showing a JSON tree view">'
    ),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /file not found: images[/\\]hero\.png/);
  assert.match(output, /index\.html:\d+/);
});

test('fails on a case-mismatched path', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'images/focus-mode.png': '',
    'index.html': indexHtml('  <img src="images/Focus-Mode.png" alt="Focus Mode">'),
  });

  // macOS is case-insensitive (reported as a case mismatch); a case-sensitive
  // filesystem reports it as missing. Either way it must fail and name the path.
  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /Focus-Mode\.png/);
});

test('fails on a font referenced only from CSS url()', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    // The stylesheet asks for Inter-SemiBold; disk has Inter-Semibold.
    'images/fonts/Inter-Semibold.woff2': '',
    'styles.css': stylesCss('Inter-SemiBold.woff2'),
    'index.html': indexHtml(),
  });
  rmSync(join(root, 'images/fonts/Inter-SemiBold.woff2'));

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /Inter-SemiBold\.woff2/);
  assert.match(output, /styles\.css:\d+/);
  assert.match(output, /url\(images\/fonts\/Inter-SemiBold\.woff2\)/);
});

test('resolves CSS urls relative to the stylesheet, not the page', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'assets/site.css': "@font-face { src: url('fonts/Inter-Bold.woff2'); }",
    'assets/fonts/Inter-Bold.woff2': '',
    'styles.css': "@import 'assets/site.css';",
    'index.html': indexHtml(),
  });

  const { code, output } = check(root);
  assert.equal(code, 0, output);
});

test('fails on a local path that escapes the site root', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml('  <img src="../secrets/hero.png" alt="">'),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /escapes the site root/);
});

test('accepts a cache-busting query string on a local asset', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml().replace('href="styles.css"', 'href="styles.css?v=2"')
      .replace('src="app.js"', 'src="app.js?v=2"'),
  });

  const { code, output } = check(root);
  assert.equal(code, 0, output);
});

// ----------------------------------------------------------------- anchors

test('fails on a dangling in-page anchor', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml('  <a href="#pricing">Pricing</a>'),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /no element with id="pricing" in index\.html/);
});

test('accepts the real in-page anchors', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml(
      '  <a href="#about">About</a><a href="#open-anywhere">Open</a>' +
        '<a href="#find-filter-focus">Find</a><a href="#analyze-compare-ask">Analyze</a>'
    ),
  });

  const { code, output } = check(root);
  assert.equal(code, 0, output);
});

test('fails on a dangling cross-page anchor', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml(),
    // privacy.html has no ids at all on the real site, so #about only exists
    // on index.html — the one cross-page anchor target there is.
    'privacy.html': `<!doctype html><html><body>
  <a href="index.html#about">About</a>
  <a href="index.html#privacy-analytics">Analytics</a>
</body></html>`,
  });

  const { code, output } = check(root, ['index.html', 'privacy.html']);
  assert.equal(code, 1, output);
  assert.match(output, /no element with id="privacy-analytics" in index\.html/);
  assert.doesNotMatch(output, /id="about"/);
});

test('reports empty href="" and href="#" the same way', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml('  <a href="">Privacy</a>\n  <a href="#">Support</a>'),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.equal(output.match(/empty link/g)?.length, 2, output);
});

// ------------------------------------------------------------------ mailto

test('fails on a typo in the support address', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml('  <a href="mailto:parsee.jsom@gmail.com">Support</a>'),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /mailto address must be parsee\.json@gmail\.com/);
});

test('accepts the live mailto that carries a ?subject query', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    // indexHtml() already contains mailto:…?subject=Parsee%20feedback.
    'index.html': indexHtml('  <a href="mailto:parsee.json@gmail.com">Support</a>'),
  });

  const { code, output } = check(root);
  assert.equal(code, 0, output);
});

test('still fails on a bad address that carries a query', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml(
      '  <a href="mailto:parsee@gmail.com?subject=Parsee%20feedback">Feedback</a>'
    ),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /got "parsee@gmail\.com"/);
});

// -------------------------------------------------------- extraction detail

test('collects og:image / twitter:image content as an external link', () => {
  const links = extractLinks(
    'index.html',
    `<meta property="og:image" content="https://nimomix.github.io/Parsee-website/images/hero.png">
<meta name="twitter:image" content="https://nimomix.github.io/Parsee-website/images/hero.png">
<meta name="description" content="Parse. See. Understand.">`
  );

  assert.equal(links.length, 2);
  assert.ok(links.every((l) => l.type === 'external'));
  assert.match(links[0].context, /<meta og:image content=/);
});

test('a local og:image is checked on disk', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml(
      '  <meta property="og:image" content="images/hero.png">'
    ),
  });

  const { code, output } = check(root);
  assert.equal(code, 1, output);
  assert.match(output, /file not found: images[/\\]hero\.png/);
});

test("a '>' inside an attribute value does not swallow later links", () => {
  const links = extractLinks(
    'index.html',
    `<img src="images/lldb-xcode.png" alt="parsee <var> at a breakpoint">
<img src="images/missing.png" alt="">`
  );

  assert.deepEqual(
    links.map((l) => l.path),
    ['images/lldb-xcode.png', 'images/missing.png']
  );
});

test('text inside an attribute value is not read as another link', () => {
  const links = extractLinks(
    'index.html',
    '<a title="see src=images/missing.png" href="privacy.html">Privacy</a>'
  );

  assert.deepEqual(
    links.map((l) => l.path),
    ['privacy.html']
  );
});

test('reports the right line for a tag whose attributes wrap across lines', () => {
  const html = `<body>
  <a
    class="feedback-btn"
    href="mailto:parsee.json@gmail.com"
  >Send feedback</a>
</body>`;

  const [link] = extractLinks('index.html', html);
  assert.equal(link.line, 4);
});

test('ignores links inside HTML comments', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': stylesCss(),
    'index.html': indexHtml('  <!-- <img src="images/gone.png" alt=""> -->'),
  });

  const { code, output } = check(root);
  assert.equal(code, 0, output);
});

test('ignores urls inside CSS comments', (t) => {
  const root = buildSite(t, {
    ...BASE_ASSETS,
    'styles.css': `${stylesCss()}\n/* src: url('images/fonts/Gone.woff2'); */`,
    'index.html': indexHtml(),
  });

  const { code, output } = check(root);
  assert.equal(code, 0, output);
});

test('collectIds reads ids from tags, not from attribute text', () => {
  const ids = collectIds(
    `<section id="about"><p title='id="ghost"'>I'm Nimrod Bar.</p></section>
<!-- <section id="commented-out"></section> -->`
  );

  assert.deepEqual([...ids], ['about']);
});

test('classifies each link type', () => {
  const links = extractLinks(
    'index.html',
    `<a href="privacy.html">Privacy</a>
<a href="#about">About</a>
<a href="mailto:parsee.json@gmail.com">Support</a>
<a href="https://apps.apple.com/us/app/parsee-json-viewer/id6756983590">App Store</a>
<a href="">Empty</a>`
  );

  assert.deepEqual(
    links.map((l) => l.type),
    ['local', 'anchor', 'mailto', 'external', 'empty']
  );
});
