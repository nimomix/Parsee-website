// Asserts the <head> contract of both pages: charset, viewport, title,
// description, the light/dark theme-color pair, index.html's Open Graph card,
// and privacy.html's robots directive.
//
// Parses the HTML with a small attribute-aware scanner rather than a DOM
// library, since the project has no build step or dependencies.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const PAGES = ['index.html', 'privacy.html'];

// --- parsing ---------------------------------------------------------------

const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** Reads attributes from `start` up to the tag's closing `>`, quotes respected. */
function readAttributes(html, start) {
  const attrs = {};
  let i = start;
  while (i < html.length) {
    while (i < html.length && /\s/.test(html[i])) i++;
    if (html[i] === '>') return { attrs, end: i + 1 };
    if (html[i] === '/' && html[i + 1] === '>') return { attrs, end: i + 2 };
    ATTR_RE.lastIndex = i;
    const match = ATTR_RE.exec(html);
    if (!match || match.index !== i || match[0] === '') {
      i++;
      continue;
    }
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
    i = ATTR_RE.lastIndex;
  }
  return { attrs, end: i };
}

function parseMetaTags(html) {
  const tags = [];
  const open = /<meta\b/gi;
  let match;
  while ((match = open.exec(html))) {
    const { attrs, end } = readAttributes(html, open.lastIndex);
    tags.push(attrs);
    open.lastIndex = end;
  }
  return tags;
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X'
        ? parseInt(body.slice(2), 16)
        : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function readPage(page) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const metas = parseMetaTags(html);
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return {
    html,
    metas,
    title: titleMatch ? decodeEntities(titleMatch[1]).trim().replace(/\s+/g, ' ') : null,
    named: (name) => metas.filter((m) => m.name?.toLowerCase() === name),
    property: (prop) => metas.filter((m) => m.property?.toLowerCase() === prop),
  };
}

/** Sole meta with the given name/property; fails loudly on zero or duplicates. */
function only(tags, label, page) {
  assert.equal(tags.length, 1, `${page}: expected exactly one ${label} meta, found ${tags.length}`);
  return tags[0];
}

// --- deployed-path helpers -------------------------------------------------

/**
 * The GitHub Pages base URL this repo actually publishes to, derived from the
 * git remote. Renaming the repo changes this, which is what makes the og:image
 * check below catch a stale absolute URL.
 */
function pagesBaseUrl() {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  const match = remote.match(/github\.com[/:]([^/]+)\/(.+?)(?:\.git)?$/);
  assert.ok(match, `could not read owner/repo from git remote "${remote}"`);
  const [, owner, repo] = match;
  return `https://${owner.toLowerCase()}.github.io/${repo}/`;
}

/**
 * fs.existsSync is case-insensitive on macOS but GitHub Pages is not, so every
 * segment is matched against its directory listing with exact case.
 */
function existsWithExactCase(relativePath) {
  let dir = root;
  for (const segment of relativePath.split('/')) {
    if (!segment || segment === '.') continue;
    let entries;
    try {
      entries = fs.readdirSync(dir);
    } catch {
      return false;
    }
    if (!entries.includes(segment)) return false;
    dir = path.join(dir, segment);
  }
  return fs.statSync(dir).isFile();
}

// --- shared head contract --------------------------------------------------

for (const page of PAGES) {
  describe(page, () => {
    const doc = readPage(page);

    test('declares a UTF-8 charset', () => {
      const charsets = doc.metas.filter((m) => 'charset' in m);
      const charset = only(charsets, 'charset', page);
      assert.equal(charset.charset.toLowerCase(), 'utf-8');
    });

    test('declares a responsive viewport', () => {
      const viewport = only(doc.named('viewport'), 'viewport', page);
      assert.match(viewport.content ?? '', /width=device-width/);
      assert.match(viewport.content ?? '', /initial-scale=1\b/);
    });

    test('has a non-empty title', () => {
      assert.ok(doc.title, `${page}: no <title> element`);
      assert.notEqual(doc.title, '', `${page}: <title> is empty`);
    });

    test('has a non-empty description', () => {
      const description = only(doc.named('description'), 'description', page);
      assert.notEqual((description.content ?? '').trim(), '', `${page}: description is empty`);
    });

    test('has a light and a dark theme-color', () => {
      const themeColors = doc.named('theme-color');
      assert.equal(
        themeColors.length,
        2,
        `${page}: expected a light/dark theme-color pair, found ${themeColors.length}`,
      );
      for (const scheme of ['light', 'dark']) {
        const media = `(prefers-color-scheme: ${scheme})`;
        const tag = themeColors.find(
          (m) => (m.media ?? '').replace(/\s+/g, ' ').trim() === media,
        );
        assert.ok(tag, `${page}: no theme-color for ${media}`);
        assert.notEqual((tag.content ?? '').trim(), '', `${page}: ${scheme} theme-color is empty`);
      }
    });
  });
}

// --- index.html: Open Graph card -------------------------------------------

describe('index.html Open Graph', () => {
  const doc = readPage('index.html');
  const og = (prop) => only(doc.property(prop), prop, 'index.html').content ?? '';

  test('declares og:type, og:title, og:description and og:image', () => {
    for (const prop of ['og:type', 'og:title', 'og:description', 'og:image']) {
      assert.notEqual(og(prop).trim(), '', `index.html: ${prop} is missing or empty`);
    }
  });

  test('og:title and og:description mirror the plain title and description', () => {
    const description = only(doc.named('description'), 'description', 'index.html');
    assert.equal(og('og:title'), doc.title);
    assert.equal(og('og:description'), description.content);
  });

  test('og:image is absolute', () => {
    const image = og('og:image');
    let url;
    assert.doesNotThrow(() => {
      url = new URL(image);
    }, `index.html: og:image "${image}" is not an absolute URL`);
    assert.equal(url.protocol, 'https:', 'index.html: og:image must be served over https');
    assert.notEqual(url.host, '', 'index.html: og:image has no host');
  });

  test('og:image points at a file that exists in this repo', () => {
    const image = og('og:image');
    const base = pagesBaseUrl();
    assert.ok(
      image.startsWith(base),
      `index.html: og:image "${image}" does not start with this repo's Pages URL "${base}" — ` +
        'the repo or owner was likely renamed',
    );
    const relativePath = image.slice(base.length);
    assert.ok(
      existsWithExactCase(relativePath),
      `index.html: og:image resolves to "${relativePath}", which is not a file in this repo ` +
        '(check the path and its exact case)',
    );
  });
});

// --- privacy.html: robots --------------------------------------------------

describe('privacy.html robots', () => {
  const doc = readPage('privacy.html');

  test('stays indexable and followable', () => {
    const robots = only(doc.named('robots'), 'robots', 'privacy.html');
    assert.equal(robots.content, 'index, follow');
  });
});
