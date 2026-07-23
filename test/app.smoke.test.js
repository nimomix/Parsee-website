'use strict';

// Smoke test for app.js's reduced-motion fallback (app.js:9-14).
// Runs the real script source in a minimal sandboxed context — no jsdom,
// no npm dependencies, just Node's built-in test runner + vm module.

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function createFadeElement() {
  const classes = new Set();
  return {
    classList: {
      add(name) { classes.add(name); },
      contains(name) { return classes.has(name); },
    },
  };
}

test('reduced-motion fallback adds is-visible to all .fade-in elements synchronously, without IntersectionObserver', () => {
  const fadeElements = [createFadeElement(), createFadeElement(), createFadeElement()];

  const fakeDocument = {
    querySelectorAll(selector) {
      assert.equal(selector, '.fade-in');
      return fadeElements;
    },
  };

  const fakeWindow = {
    matchMedia(query) {
      assert.equal(query, '(prefers-reduced-motion: reduce)');
      return { matches: true };
    },
  };
  // IntersectionObserver is deliberately absent from the context: if the
  // reduced-motion branch failed to short-circuit, referencing it below
  // would throw a ReferenceError and fail this test.

  const context = vm.createContext({ window: fakeWindow, document: fakeDocument });
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

  vm.runInContext(source, context, { filename: 'app.js' });

  for (const el of fadeElements) {
    assert.equal(el.classList.contains('is-visible'), true);
  }
});
