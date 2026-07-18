// Unit tests for the fade-in IntersectionObserver logic in app.js.
// Uses only Node's built-in test runner + vm module — no dependencies,
// no jsdom. app.js is executed inside a sandbox with a minimal fake DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

function makeElement() {
  const classes = new Set();
  return {
    classList: {
      add: (c) => classes.add(c),
      contains: (c) => classes.has(c),
    },
  };
}

class FakeIntersectionObserver {
  constructor(callback, options) {
    this.callback = callback;
    this.options = options;
    this.observed = [];
    FakeIntersectionObserver.lastInstance = this;
  }
  observe(el) {
    this.observed.push(el);
  }
  unobserve(el) {
    this.observed = this.observed.filter((e) => e !== el);
  }
}

// Runs app.js in a fresh sandbox so each test starts from a clean IIFE run.
function runApp({ reducedMotion = false, withObserver = true, elements = [] }) {
  FakeIntersectionObserver.lastInstance = undefined;

  const document = {
    querySelectorAll: (selector) => {
      assert.equal(selector, '.fade-in');
      return elements;
    },
  };

  const sandbox = {
    document,
    matchMedia: () => ({ matches: reducedMotion }),
  };
  sandbox.window = sandbox; // window IS the global object, as in real browsers
  if (withObserver) {
    sandbox.IntersectionObserver = FakeIntersectionObserver;
  }

  vm.createContext(sandbox);
  vm.runInContext(appSource, sandbox);

  return FakeIntersectionObserver.lastInstance;
}

test('prefers-reduced-motion: adds is-visible to all fade-in elements immediately, without observing', () => {
  const els = [makeElement(), makeElement()];
  const instance = runApp({ reducedMotion: true, withObserver: true, elements: els });

  assert.equal(instance, undefined, 'observer must never be constructed');
  for (const el of els) {
    assert.ok(el.classList.contains('is-visible'));
  }
});

test('no IntersectionObserver support: falls back the same way as reduced motion', () => {
  const els = [makeElement(), makeElement()];
  const instance = runApp({ reducedMotion: false, withObserver: false, elements: els });

  assert.equal(instance, undefined, 'observer must never be constructed');
  for (const el of els) {
    assert.ok(el.classList.contains('is-visible'));
  }
});

test('normal path: observes elements and leaves them hidden until they intersect', () => {
  const els = [makeElement(), makeElement()];
  const instance = runApp({ reducedMotion: false, withObserver: true, elements: els });

  assert.ok(instance, 'observer should be constructed');
  assert.equal(instance.observed.length, 2);
  assert.ok(instance.observed.includes(els[0]));
  assert.ok(instance.observed.includes(els[1]));
  for (const el of els) {
    assert.equal(el.classList.contains('is-visible'), false);
  }
});

test('normal path: isIntersecting entries get is-visible and are unobserved; others are left alone', () => {
  const els = [makeElement(), makeElement()];
  const instance = runApp({ reducedMotion: false, withObserver: true, elements: els });

  instance.callback(
    [
      { target: els[0], isIntersecting: true },
      { target: els[1], isIntersecting: false },
    ],
    instance
  );

  assert.ok(els[0].classList.contains('is-visible'));
  assert.equal(els[1].classList.contains('is-visible'), false);

  assert.equal(instance.observed.length, 1);
  assert.ok(instance.observed.includes(els[1]), 'non-intersecting element stays observed');
  assert.ok(!instance.observed.includes(els[0]), 'intersecting element gets unobserved');
});
