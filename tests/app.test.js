'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { initFadeIn } = require('../app.js');

// --- Minimal DOM stubs ---------------------------------------------------

function makeElement() {
  const classes = new Set();
  return {
    classList: {
      add: (c) => classes.add(c),
      contains: (c) => classes.has(c),
    },
    get isVisible() {
      return classes.has('is-visible');
    },
  };
}

// Builds a stub window/document pair.
//   opts.reduced           -> matchMedia reports prefers-reduced-motion
//   opts.hasObserver       -> whether IntersectionObserver exists on window
//   opts.count             -> number of .fade-in elements
function makeEnv({ reduced = false, hasObserver = true, count = 3 } = {}) {
  const elements = Array.from({ length: count }, makeElement);

  const observed = [];
  const unobserved = [];
  let capturedCallback = null;
  let capturedOptions = null;

  const win = {
    matchMedia: (query) => {
      assert.equal(query, '(prefers-reduced-motion: reduce)');
      return { matches: reduced };
    },
  };

  if (hasObserver) {
    win.IntersectionObserver = class {
      constructor(cb, options) {
        capturedCallback = cb;
        capturedOptions = options;
      }
      observe(el) {
        observed.push(el);
      }
      unobserve(el) {
        unobserved.push(el);
      }
    };
  }

  const doc = {
    querySelectorAll: (selector) => {
      assert.equal(selector, '.fade-in');
      return elements;
    },
  };

  return {
    win,
    doc,
    elements,
    observed,
    unobserved,
    get callback() {
      return capturedCallback;
    },
    get options() {
      return capturedOptions;
    },
  };
}

// --- Tests ---------------------------------------------------------------

test('reduced motion: every element is made visible immediately, none observed', () => {
  const env = makeEnv({ reduced: true });
  initFadeIn(env.win, env.doc);

  assert.ok(env.elements.every((el) => el.isVisible));
  assert.equal(env.observed.length, 0);
});

test('no IntersectionObserver support: falls back to immediate visibility', () => {
  const env = makeEnv({ hasObserver: false });
  initFadeIn(env.win, env.doc);

  assert.ok(env.elements.every((el) => el.isVisible));
});

test('observer path: elements are observed, not yet visible, with expected options', () => {
  const env = makeEnv({ count: 2 });
  initFadeIn(env.win, env.doc);

  assert.equal(env.observed.length, 2);
  assert.ok(env.elements.every((el) => !el.isVisible));
  assert.deepEqual(env.options, {
    rootMargin: '0px 0px -10% 0px',
    threshold: 0.1,
  });
});

test('observer callback: intersecting entries become visible and are unobserved', () => {
  const env = makeEnv({ count: 2 });
  initFadeIn(env.win, env.doc);

  const [a, b] = env.elements;
  const obs = { unobserve: (el) => env.unobserved.push(el) };

  env.callback(
    [
      { isIntersecting: true, target: a },
      { isIntersecting: false, target: b },
    ],
    obs
  );

  assert.ok(a.isVisible, 'intersecting element becomes visible');
  assert.ok(!b.isVisible, 'non-intersecting element stays hidden');
  assert.deepEqual(env.unobserved, [a], 'only the visible element is unobserved');
});
