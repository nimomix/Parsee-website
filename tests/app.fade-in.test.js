// Smoke test for the IntersectionObserver fade-in wiring in app.js.
// Runs app.js in a vm sandbox with a fake DOM/IntersectionObserver so we can
// simulate an intersecting entry without a real browser.
//
// Run with: node --test tests/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeElement() {
  return {
    classList: {
      added: [],
      add(cls) {
        this.added.push(cls);
      },
    },
  };
}

class FakeIntersectionObserver {
  constructor(callback, options) {
    this.callback = callback;
    this.options = options;
    this.observed = [];
    this.unobserveCalls = [];
    FakeIntersectionObserver.instances.push(this);
  }
  observe(el) {
    this.observed.push(el);
  }
  unobserve(el) {
    this.unobserveCalls.push(el);
  }
}
FakeIntersectionObserver.instances = [];

function runAppJs({ fadeEl }) {
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.IntersectionObserver = FakeIntersectionObserver;
  sandbox.matchMedia = () => ({ matches: false });
  sandbox.document = {
    querySelectorAll(selector) {
      assert.equal(selector, '.fade-in');
      return [fadeEl];
    },
  };

  vm.createContext(sandbox);
  const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  vm.runInContext(source, sandbox, { filename: 'app.js' });

  return FakeIntersectionObserver.instances[FakeIntersectionObserver.instances.length - 1];
}

test('IntersectionObserver path adds is-visible on intersection and unobserves after', () => {
  const fadeEl = makeElement();
  const observer = runAppJs({ fadeEl });

  assert.equal(observer.observed.length, 1, 'element should be observed');
  assert.equal(observer.unobserveCalls.length, 0, 'should not unobserve before intersecting');

  // Simulate the browser firing an intersecting entry.
  observer.callback([{ isIntersecting: true, target: fadeEl }], observer);

  assert.deepEqual(fadeEl.classList.added, ['is-visible']);
  assert.equal(observer.unobserveCalls.length, 1, 'unobserve should be called exactly once');
  assert.equal(observer.unobserveCalls[0], fadeEl);
});

test('IntersectionObserver path ignores non-intersecting entries', () => {
  const fadeEl = makeElement();
  const observer = runAppJs({ fadeEl });

  observer.callback([{ isIntersecting: false, target: fadeEl }], observer);

  assert.deepEqual(fadeEl.classList.added, []);
  assert.equal(observer.unobserveCalls.length, 0);
});
