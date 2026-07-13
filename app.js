// Parsee marketing site — minimal interactivity.
// 1) IntersectionObserver-driven fade-in for .fade-in elements.
// 2) Falls back gracefully when IntersectionObserver isn't available
//    (everything appears immediately, no transforms).
//
// The behaviour lives in initFadeIn(win, doc) so it can be unit-tested with a
// stub DOM under Node. In a browser it still runs automatically on load.

(function () {
  const FADE_SELECTOR = '.fade-in';

  function initFadeIn(win, doc) {
    // Reduced-motion users get instant visibility — never observe.
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !('IntersectionObserver' in win)) {
      doc.querySelectorAll(FADE_SELECTOR).forEach(el => el.classList.add('is-visible'));
      return;
    }

    const observer = new win.IntersectionObserver((entries, obs) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      }
    }, {
      rootMargin: '0px 0px -10% 0px',
      threshold: 0.1
    });

    doc.querySelectorAll(FADE_SELECTOR).forEach(el => observer.observe(el));
  }

  // Run automatically in a browser environment.
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    initFadeIn(window, document);
  }

  // Expose for Node-based unit tests (no effect in the browser).
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initFadeIn };
  }
})();
