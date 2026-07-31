#!/usr/bin/env node
// Link checker for the Parsee marketing site. Plain Node, no dependencies.
//
//   node scripts/check-links.mjs         # check the site
//   node --test 'scripts/*.test.mjs'     # run this script's own tests
//
// Parses the site's HTML pages plus every stylesheet they pull in, collects
// every link, and validates the local ones: relative paths must exist on disk
// (case-sensitively, since GitHub Pages serves from a case-sensitive
// filesystem), #anchors must match an id in the page they point at, and
// mailto: links must use the one real support address. External links are
// collected but not checked here — Part 2 takes those.
//
// Stylesheets are followed because the self-hosted Inter fonts are referenced
// only from CSS url(), so an HTML-only pass would never see them.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PAGES = ['index.html', 'privacy.html'];
const SUPPORT_EMAIL = 'parsee.json@gmail.com';

const LINK_TAGS = ['a', 'img', 'link', 'script', 'source'];
const LINK_ATTRS = ['href', 'src'];

// <meta> keys whose content= is a URL (the social sharing preview).
const META_URL_KEYS = new Set([
  'og:image',
  'og:image:url',
  'og:image:secure_url',
  'twitter:image',
  'twitter:image:src',
]);

// ---------------------------------------------------------------- extraction

// Blank out comments so commented-out markup isn't checked, keeping the
// original length (and newlines) so line numbers stay accurate.
function blank(source, re) {
  return source.replace(re, (match) => match.replace(/[^\n]/g, ' '));
}

const stripHtmlComments = (html) => blank(html, /<!--[\s\S]*?-->/g);
const stripCssComments = (css) => blank(css, /\/\*[\s\S]*?\*\//g);

function lineAt(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (source[i] === '\n') line++;
  return line;
}

function decodeEntities(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}

// A tag's attribute blob may contain '>' inside a quoted value, so quoted
// runs are matched as units rather than stopping at the first '>'.
const TAG_RE = /<([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;

// Walks name[=value] pairs in order, consuming each value, so text inside a
// value (title="see src=foo") can never be read as an attribute of its own.
const ATTR_RE = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function parseAttrs(attrString) {
  const attrs = [];
  for (const match of attrString.matchAll(ATTR_RE)) {
    attrs.push({
      name: match[1].toLowerCase(),
      // null = valueless attribute (defer, async); '' = href="" (a real link).
      value: match[2] ?? match[3] ?? match[4] ?? null,
      index: match.index,
    });
  }
  return attrs;
}

// empty    — href="" or href="#": a link that just reloads the current page
// anchor   — a fragment-only link (#about) into the current page
// mailto   — mailto: link
// external — absolute URL or any other scheme; not checked here
// local    — a relative path on this site (may carry ?query and/or #fragment)
function classify(value) {
  if (value === '' || value === '#') return 'empty';
  if (value.startsWith('#')) return 'anchor';
  if (/^mailto:/i.test(value)) return 'mailto';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    return 'external';
  }
  return 'local';
}

// One link record: { page, line, raw, type, path, query, fragment, context }
// `page` is the file the link was found in (an HTML page or a stylesheet),
// `context` is the source snippet shown in failure output.
function linkRecord(page, line, rawValue, context) {
  const raw = rawValue.trim();
  const type = classify(raw);

  let path = '';
  let query = '';
  let fragment = '';

  if (type === 'local' || type === 'anchor') {
    const hashAt = raw.indexOf('#');
    let head = hashAt === -1 ? raw : raw.slice(0, hashAt);
    fragment = hashAt === -1 ? '' : raw.slice(hashAt + 1);

    const queryAt = head.indexOf('?');
    if (queryAt !== -1) {
      query = head.slice(queryAt + 1);
      head = head.slice(0, queryAt);
    }
    if (type === 'local') path = head;
  }

  return { page, line, raw, type, path, query, fragment, context };
}

export function extractLinks(page, html) {
  const source = stripHtmlComments(html);
  const links = [];

  for (const tagMatch of source.matchAll(TAG_RE)) {
    const tag = tagMatch[1].toLowerCase();
    // Attributes start after '<' and the tag name.
    const attrsOffset = tagMatch.index + 1 + tagMatch[1].length;
    const attrs = parseAttrs(tagMatch[2]);
    const lineOf = (attr) => lineAt(source, attrsOffset + attr.index);

    if (LINK_TAGS.includes(tag)) {
      for (const attr of attrs) {
        if (!LINK_ATTRS.includes(attr.name) || attr.value === null) continue;
        const raw = decodeEntities(attr.value).trim();
        links.push(
          linkRecord(page, lineOf(attr), raw, `<${tag} ${attr.name}="${raw}">`)
        );
      }
    }

    if (tag === 'meta') {
      const key = attrs
        .find((a) => a.name === 'property' || a.name === 'name')
        ?.value?.toLowerCase();
      const content = attrs.find((a) => a.name === 'content');
      if (key && META_URL_KEYS.has(key) && content?.value != null) {
        const raw = decodeEntities(content.value).trim();
        links.push(
          linkRecord(page, lineOf(content), raw, `<meta ${key} content="${raw}">`)
        );
      }
    }
  }

  return links;
}

// url(...) covers plain references and `@import url(...)`; the bare-string
// `@import "other.css"` form is picked up separately.
const CSS_URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/g;
const CSS_IMPORT_RE = /@import\s+(?:"([^"]*)"|'([^']*)')/g;

export function extractCssLinks(file, css) {
  const source = stripCssComments(css);
  const links = [];

  for (const match of source.matchAll(CSS_URL_RE)) {
    const raw = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    links.push(linkRecord(file, lineAt(source, match.index), raw, `url(${raw})`));
  }
  for (const match of source.matchAll(CSS_IMPORT_RE)) {
    const raw = (match[1] ?? match[2] ?? '').trim();
    links.push(
      linkRecord(file, lineAt(source, match.index), raw, `@import "${raw}"`)
    );
  }

  return links;
}

export function collectIds(html) {
  const source = stripHtmlComments(html);
  const ids = new Set();
  for (const tagMatch of source.matchAll(TAG_RE)) {
    for (const attr of parseAttrs(tagMatch[2])) {
      if (attr.name === 'id' && attr.value) ids.add(attr.value.trim());
    }
  }
  return ids;
}

// --------------------------------------------------------------- validation

function decodePath(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

// Site-root-relative path a local link resolves to ('' if it has no path).
function sitePath(link) {
  if (!link.path) return '';
  const decoded = decodePath(link.path);
  return link.path.startsWith('/')
    ? normalize(decoded.replace(/^\/+/, ''))
    : normalize(join(dirname(link.page), decoded));
}

const isStylesheet = (link) =>
  link.type === 'local' && /\.css$/i.test(link.path);

// existsSync is case-insensitive on macOS; GitHub Pages is not. Walk the path
// segment by segment and require an exact directory-entry match.
function existsCaseSensitive(root, relPath) {
  let dir = root;
  for (const segment of relPath.split(sep)) {
    if (!segment || segment === '.') continue;
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return false;
    }
    if (!entries.includes(segment)) return false;
    dir = join(dir, segment);
  }
  return true;
}

function checkLocal(link, root, failures) {
  // A link that is only a ?query or #fragment has nothing to resolve on disk.
  if (!link.path) return;

  const rel = sitePath(link);
  if (rel.startsWith('..')) {
    failures.push({ link, message: 'path escapes the site root' });
    return;
  }

  const abs = join(root, rel);
  if (!existsSync(abs)) {
    failures.push({ link, message: `file not found: ${rel}` });
    return;
  }
  if (!existsCaseSensitive(root, rel)) {
    failures.push({
      link,
      message: `file exists but the case does not match: ${rel}`,
    });
    return;
  }
  if (statSync(abs).isDirectory()) {
    failures.push({ link, message: `path is a directory, not a file: ${rel}` });
  }
}

function checkFragment(link, idsByPage, failures) {
  if (!link.fragment) return;

  const targetPage = link.type === 'anchor' ? link.page : sitePath(link);
  const ids = idsByPage.get(targetPage);
  if (!ids) {
    // Fragment on a page we didn't parse (or a non-HTML file) — nothing to
    // check against, and the path itself was validated separately.
    return;
  }
  if (!ids.has(link.fragment)) {
    failures.push({
      link,
      message: `no element with id="${link.fragment}" in ${targetPage}`,
    });
  }
}

// The address must be the support address exactly; a ?subject=… query is
// allowed (index.html's "Send feedback" button uses one).
function checkMailto(link, failures) {
  const address = link.raw.slice('mailto:'.length).split('?')[0];
  if (decodePath(address) !== SUPPORT_EMAIL) {
    failures.push({
      link,
      message: `mailto address must be ${SUPPORT_EMAIL}, got "${address}"`,
    });
  }
}

export function checkLinks(links, idsByPage, root = ROOT) {
  const failures = [];
  for (const link of links) {
    switch (link.type) {
      case 'local':
        checkLocal(link, root, failures);
        checkFragment(link, idsByPage, failures);
        break;
      case 'anchor':
        checkFragment(link, idsByPage, failures);
        break;
      case 'mailto':
        checkMailto(link, failures);
        break;
      case 'empty':
        failures.push({
          link,
          message: 'empty link — it just reloads the current page',
        });
        break;
      case 'external':
        // Part 2 checks these.
        break;
    }
  }
  return failures;
}

// --------------------------------------------------------------------- main

export function run({ root = ROOT, pages = PAGES, out = console } = {}) {
  const links = [];
  const idsByPage = new Map();

  for (const page of pages) {
    const abs = join(root, page);
    if (!existsSync(abs)) {
      out.error(`✗ ${page} — page not found`);
      return 1;
    }
    const html = readFileSync(abs, 'utf8');
    links.push(...extractLinks(page, html));
    idsByPage.set(page, collectIds(html));
  }

  // Follow stylesheets (and anything they @import) for their own assets.
  const scannedCss = [];
  const queue = links.filter(isStylesheet).map(sitePath);
  while (queue.length) {
    const rel = queue.shift();
    if (!rel || rel.startsWith('..') || scannedCss.includes(rel)) continue;
    const abs = join(root, rel);
    // A missing or miscased stylesheet is already reported as a broken link.
    if (!existsSync(abs) || statSync(abs).isDirectory()) continue;
    scannedCss.push(rel);

    const cssLinks = extractCssLinks(rel, readFileSync(abs, 'utf8'));
    links.push(...cssLinks);
    queue.push(...cssLinks.filter(isStylesheet).map(sitePath));
  }

  const failures = checkLinks(links, idsByPage, root);
  const sources = [...pages, ...scannedCss].join(', ');
  const counts = links.reduce((acc, link) => {
    acc[link.type] = (acc[link.type] ?? 0) + 1;
    return acc;
  }, {});
  const summary = ['local', 'anchor', 'mailto', 'external', 'empty']
    .map((type) => `${counts[type] ?? 0} ${type}`)
    .join(', ');

  if (failures.length) {
    out.error(`✗ ${failures.length} broken link(s):\n`);
    for (const { link, message } of failures) {
      out.error(`  ${link.page}:${link.line}  ${link.context}`);
      out.error(`    ${message}\n`);
    }
    out.error(`Checked ${links.length} links in ${sources} (${summary}).`);
    return 1;
  }

  out.log(
    `✓ ${links.length} links OK in ${sources} (${summary}; external skipped).`
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exit(run());
}
