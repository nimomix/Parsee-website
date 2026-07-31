#!/usr/bin/env node
// Link checker for the Parsee marketing site. Plain Node, no dependencies.
//
//   node scripts/check-links.mjs
//
// Parses the site's HTML pages, collects every href/src, and validates the
// local ones: relative paths must exist on disk (case-sensitively, since
// GitHub Pages serves from a case-sensitive filesystem), #anchors must match
// an id in the page they point at, and mailto: links must use the one real
// support address. External links are collected but not checked here.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PAGES = ['index.html', 'privacy.html'];
const SUPPORT_EMAIL = 'parsee.json@gmail.com';

const LINK_TAGS = ['a', 'img', 'link', 'script', 'source'];
const LINK_ATTRS = ['href', 'src'];

// ---------------------------------------------------------------- extraction

// Blank out HTML comments so commented-out markup isn't checked, keeping the
// original length (and newlines) so line numbers stay accurate.
function stripComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, (match) =>
    match.replace(/[^\n]/g, ' ')
  );
}

function lineAt(html, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (html[i] === '\n') line++;
  return line;
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'");
}

// local  — a relative path on this site (may also carry a #fragment)
// anchor — a fragment-only link (#about) into the current page
// mailto — mailto: link
// external — absolute URL or any other scheme; not checked here
function classify(value) {
  if (value.startsWith('#')) return 'anchor';
  if (/^mailto:/i.test(value)) return 'mailto';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    return 'external';
  }
  return 'local';
}

// Returns a flat list of link records:
//   { page, line, tag, attr, raw, type, path, fragment }
export function extractLinks(page, html) {
  const source = stripComments(html);
  const links = [];
  const tagRe = new RegExp(`<(${LINK_TAGS.join('|')})\\b([^>]*)>`, 'gi');

  for (const tagMatch of source.matchAll(tagRe)) {
    const tag = tagMatch[1].toLowerCase();
    const attrs = tagMatch[2];
    const attrRe = new RegExp(
      `(?:^|\\s)(${LINK_ATTRS.join('|')})\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
      'gi'
    );

    for (const attrMatch of attrs.matchAll(attrRe)) {
      const attr = attrMatch[1].toLowerCase();
      const raw = decodeEntities(
        attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? ''
      ).trim();
      if (!raw) continue;

      const type = classify(raw);
      const hashAt = type === 'local' ? raw.indexOf('#') : -1;
      links.push({
        page,
        line: lineAt(source, tagMatch.index + attrMatch.index),
        tag,
        attr,
        raw,
        type,
        path: type === 'local' ? (hashAt === -1 ? raw : raw.slice(0, hashAt)) : '',
        fragment:
          type === 'anchor'
            ? raw.slice(1)
            : hashAt === -1
              ? ''
              : raw.slice(hashAt + 1),
      });
    }
  }

  return links;
}

export function collectIds(html) {
  const ids = new Set();
  const idRe = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  for (const match of stripComments(html).matchAll(idRe)) {
    const id = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (id) ids.add(id);
  }
  return ids;
}

// --------------------------------------------------------------- validation

// existsSync is case-insensitive on macOS; GitHub Pages is not. Walk the path
// segment by segment and require an exact directory-entry match.
function existsCaseSensitive(relPath) {
  let dir = ROOT;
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

function decodePath(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function checkLocal(link, failures) {
  // A bare "#" or a link that is only a fragment is handled as an anchor.
  if (!link.path) return;

  if (/^\/\//.test(link.path)) {
    failures.push({ link, message: 'protocol-relative URL treated as local' });
    return;
  }

  const rel = link.path.startsWith('/')
    ? normalize(decodePath(link.path).replace(/^\/+/, ''))
    : normalize(join(dirname(link.page), decodePath(link.path)));

  if (rel.startsWith('..')) {
    failures.push({ link, message: 'path escapes the site root' });
    return;
  }

  const abs = join(ROOT, rel);
  if (!existsSync(abs)) {
    failures.push({ link, message: `file not found: ${rel}` });
    return;
  }
  if (!existsCaseSensitive(rel)) {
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
  if (!link.fragment) {
    if (link.type === 'anchor') {
      failures.push({ link, message: 'empty anchor' });
    }
    return;
  }

  const targetPage =
    link.type === 'anchor'
      ? link.page
      : normalize(join(dirname(link.page), decodePath(link.path)));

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

function checkMailto(link, failures) {
  const address = link.raw.slice('mailto:'.length).split('?')[0];
  if (decodePath(address) !== SUPPORT_EMAIL) {
    failures.push({
      link,
      message: `mailto address must be ${SUPPORT_EMAIL}, got "${address}"`,
    });
  }
}

export function checkLinks(links, idsByPage) {
  const failures = [];
  for (const link of links) {
    switch (link.type) {
      case 'local':
        checkLocal(link, failures);
        checkFragment(link, idsByPage, failures);
        break;
      case 'anchor':
        checkFragment(link, idsByPage, failures);
        break;
      case 'mailto':
        checkMailto(link, failures);
        break;
      case 'external':
        // Part 2 checks these.
        break;
    }
  }
  return failures;
}

// --------------------------------------------------------------------- main

export function run(pages = PAGES) {
  const links = [];
  const idsByPage = new Map();

  for (const page of pages) {
    const abs = join(ROOT, page);
    if (!existsSync(abs)) {
      console.error(`✗ ${page} — page not found`);
      return 1;
    }
    const html = readFileSync(abs, 'utf8');
    links.push(...extractLinks(page, html));
    idsByPage.set(page, collectIds(html));
  }

  const failures = checkLinks(links, idsByPage);
  const counts = links.reduce((acc, link) => {
    acc[link.type] = (acc[link.type] ?? 0) + 1;
    return acc;
  }, {});
  const summary = ['local', 'anchor', 'mailto', 'external']
    .map((type) => `${counts[type] ?? 0} ${type}`)
    .join(', ');

  if (failures.length) {
    console.error(`✗ ${failures.length} broken link(s):\n`);
    for (const { link, message } of failures) {
      console.error(`  ${link.page}:${link.line}  <${link.tag} ${link.attr}="${link.raw}">`);
      console.error(`    ${message}\n`);
    }
    console.error(`Checked ${links.length} links in ${pages.join(', ')} (${summary}).`);
    return 1;
  }

  console.log(
    `✓ ${links.length} links OK in ${pages.join(', ')} (${summary}; external skipped).`
  );
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exit(run());
}
