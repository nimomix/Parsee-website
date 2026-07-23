// @ts-check
const { test, expect } = require('@playwright/test');

// Below the `min-width: 768px` breakpoint in styles.css, versus a
// comfortably-desktop width above the `min-width: 1024px` breakpoint.
const SCENARIOS = [
  { name: 'desktop-light', viewport: { width: 1440, height: 900 }, colorScheme: 'light' },
  { name: 'desktop-dark', viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
  { name: 'mobile-light', viewport: { width: 375, height: 812 }, colorScheme: 'light' },
  { name: 'mobile-dark', viewport: { width: 375, height: 812 }, colorScheme: 'dark' },
];

for (const scenario of SCENARIOS) {
  test(`landing page — ${scenario.name}`, async ({ page }) => {
    await page.setViewportSize(scenario.viewport);
    // Reduced motion makes app.js reveal every .fade-in element immediately
    // instead of waiting on IntersectionObserver, so the full-page screenshot
    // doesn't depend on scroll position.
    await page.emulateMedia({ colorScheme: scenario.colorScheme, reducedMotion: 'reduce' });

    await page.goto('/index.html');

    // Screenshots below the fold use loading="lazy", so without forcing them
    // eager the full-page height (and thus the screenshot) depends on how far
    // Playwright happened to scroll before capturing — flaky across runs.
    await page.evaluate(() => {
      document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
        img.loading = 'eager';
      });
    });
    await page.evaluate(() =>
      Promise.all(
        Array.from(document.images).map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.addEventListener('load', resolve, { once: true });
                img.addEventListener('error', resolve, { once: true });
              })
        )
      )
    );
    await page.evaluate(() => document.fonts.ready);

    await expect(page).toHaveScreenshot(`${scenario.name}.png`, {
      fullPage: true,
      animations: 'disabled',
    });
  });
}
