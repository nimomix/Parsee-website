// Runs app.js in a sandboxed vm context with mocked DOM/browser globals,
// since the project has no build step or DOM-testing dependency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appJsSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

function makeElement() {
  const el = { classes: new Set() };
  el.classList = { add: (cls) => el.classes.add(cls) };
  return el;
}

function makeDocument(elements) {
  return {
    querySelectorAll(selector) {
      assert.equal(selector, '.fade-in');
      return elements;
    },
  };
}

class FakeIntersectionObserver {
  constructor(callback, options) {
    this.callback = callback;
    this.options = options;
    this.observedTargets = [];
    this.unobservedTargets = [];
    FakeIntersectionObserver.instances.push(this);
  }
  observe(target) {
    this.observedTargets.push(target);
  }
  unobserve(target) {
    this.unobservedTargets.push(target);
  }
}

// Runs app.js in a fresh sandbox where `window` IS the global object,
// mirroring the browser so bare `document`/`IntersectionObserver`
// references and `window.matchMedia` resolve to the same mocks.
function runAppJs({ reducedMotion, elements, withIntersectionObserver }) {
  FakeIntersectionObserver.instances = [];

  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.document = makeDocument(elements);
  sandbox.matchMedia = () => ({ matches: reducedMotion });
  if (withIntersectionObserver) {
    sandbox.IntersectionObserver = FakeIntersectionObserver;
  }

  vm.createContext(sandbox);
  vm.runInContext(appJsSource, sandbox);

  return FakeIntersectionObserver.instances[0];
}

test('prefers-reduced-motion adds is-visible immediately and never observes', () => {
  const elements = [makeElement(), makeElement()];

  const observer = runAppJs({
    reducedMotion: true,
    elements,
    withIntersectionObserver: true,
  });

  for (const el of elements) {
    assert.ok(el.classes.has('is-visible'));
  }
  assert.equal(observer, undefined);
});

test('missing IntersectionObserver falls back to immediate visibility', () => {
  const elements = [makeElement(), makeElement()];

  const observer = runAppJs({
    reducedMotion: false,
    elements,
    withIntersectionObserver: false,
  });

  for (const el of elements) {
    assert.ok(el.classes.has('is-visible'));
  }
  assert.equal(observer, undefined);
});

test('an intersecting entry adds is-visible and unobserves only that target', () => {
  const elA = makeElement();
  const elB = makeElement();

  const observer = runAppJs({
    reducedMotion: false,
    elements: [elA, elB],
    withIntersectionObserver: true,
  });

  assert.deepEqual(observer.observedTargets, [elA, elB]);

  observer.callback(
    [
      { isIntersecting: true, target: elA },
      { isIntersecting: false, target: elB },
    ],
    observer
  );

  assert.ok(elA.classes.has('is-visible'));
  assert.ok(!elB.classes.has('is-visible'));
  assert.deepEqual(observer.unobservedTargets, [elA]);
});
