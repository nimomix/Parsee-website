#!/usr/bin/env node
'use strict';

// Static link checker for the Parsee marketing site.
//
// For every HTML page it verifies that:
//   • local href/src targets (files and images) exist on disk, and
//   • in-page and cross-page "#anchor" fragments resolve to an element id.
//
// External links (http/https/mailto/tel) are intentionally NOT fetched — this
// stays offline, deterministic, and fast so it can gate every push/PR.
// Exits non-zero (with a report) when any local reference is broken.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PAGES = ['index.html', 'privacy.html'];

const readFile = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// Extract values of href="…" / src="…" attributes.
function extractRefs(html) {
  const refs = [];
  const re = /(?:href|src)\s*=\s*"([^"]*)"/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    refs.push(m[1].trim());
  }
  return refs;
}

// Extract all id="…" values from a page.
function extractIds(html) {
  const ids = new Set();
  const re = /id\s*=\s*"([^"]*)"/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    ids.add(m[1].trim());
  }
  return ids;
}

const isExternal = (ref) => /^(?:https?:|mailto:|tel:|data:)/i.test(ref);

// Build a map of page -> set of ids so cross-page fragments can be checked.
const idsByPage = {};
for (const page of PAGES) {
  idsByPage[page] = extractIds(readFile(page));
}

const errors = [];
let checked = 0;

for (const page of PAGES) {
  const html = readFile(page);
  for (const ref of extractRefs(html)) {
    if (!ref || isExternal(ref)) continue;

    checked++;

    // Split off a fragment, if present.
    const hashIndex = ref.indexOf('#');
    const pathPart = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
    const fragment = hashIndex === -1 ? '' : ref.slice(hashIndex + 1);

    // Resolve which page the fragment (if any) belongs to.
    let targetPage = page;

    if (pathPart) {
      // A file/asset reference — must exist on disk.
      if (!exists(pathPart)) {
        errors.push(`${page}: missing file "${pathPart}" (from "${ref}")`);
        continue;
      }
      if (pathPart.endsWith('.html')) {
        targetPage = pathPart;
      } else if (fragment) {
        // Fragment against a non-HTML asset can't be validated — skip.
        targetPage = null;
      }
    }

    if (fragment && targetPage) {
      const ids = idsByPage[targetPage];
      if (!ids) {
        // Linked HTML page isn't in our known set; existence was already checked.
        continue;
      }
      if (!ids.has(fragment)) {
        errors.push(`${page}: broken anchor "#${fragment}" -> ${targetPage} (from "${ref}")`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`Link check FAILED — ${errors.length} broken reference(s):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}

console.log(`Link check passed — ${checked} local reference(s) across ${PAGES.length} page(s) OK.`);
