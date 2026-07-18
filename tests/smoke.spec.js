// @ts-check
const { test, expect } = require('@playwright/test');

const APP_STORE_URL = 'https://apps.apple.com/us/app/parsee-json-viewer/id6756983590';
const FEEDBACK_MAILTO = 'mailto:parsee.json@gmail.com?subject=Parsee%20feedback';

/** Scrolls the page to the bottom in steps so lazy-loaded images and
 * IntersectionObserver-driven .fade-in elements get a chance to trigger. */
async function scrollThroughPage(page) {
  await page.evaluate(async () => {
    // The site uses `scroll-behavior: smooth`; force instant jumps so this
    // loop's scrollTop reads reflect each step immediately.
    const previousBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';

    const step = window.innerHeight || 800;
    let last = -1;
    while (document.scrollingElement.scrollTop !== last) {
      last = document.scrollingElement.scrollTop;
      window.scrollBy(0, step);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    document.documentElement.style.scrollBehavior = previousBehavior;
  });
}

/** Collects console/page errors so tests can assert none occurred. */
function collectConsoleErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

for (const path of ['/index.html', '/privacy.html']) {
  test.describe(`${path}`, () => {
    test(`loads with no console errors`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await page.waitForLoadState('networkidle');
      expect(errors).toEqual([]);
    });

    test(`all images load successfully`, async ({ page }) => {
      await page.goto(path);
      await scrollThroughPage(page);
      await page.waitForLoadState('networkidle');

      const images = page.locator('img');
      const count = await images.count();
      expect(count).toBeGreaterThan(0);

      for (let i = 0; i < count; i++) {
        const img = images.nth(i);
        const src = await img.getAttribute('src');
        await expect(
          img,
          `image with src="${src}" should have naturalWidth > 0`
        ).toHaveJSProperty('complete', true);
        const naturalWidth = await img.evaluate((el) => el.naturalWidth);
        expect(naturalWidth, `image with src="${src}" failed to load`).toBeGreaterThan(0);
      }
    });

    test(`App Store links point to the correct URL`, async ({ page }) => {
      await page.goto(path);
      const links = page.locator('a.appstore-link');
      const count = await links.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        await expect(links.nth(i)).toHaveAttribute('href', APP_STORE_URL);
      }
    });
  });
}

test.describe('index.html', () => {
  test('hero section renders', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('header.hero')).toBeVisible();
    await expect(page.locator('h1.hero-wordmark')).toHaveText('Parsee');
    await expect(page.locator('.hero-icon')).toBeVisible();
  });

  test('feedback mailto link is correct', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('a.feedback-btn')).toHaveAttribute('href', FEEDBACK_MAILTO);
  });

  test('.fade-in elements gain is-visible after scroll', async ({ page }) => {
    await page.goto('/index.html');

    const fadeIns = page.locator('.fade-in');
    const count = await fadeIns.count();
    expect(count).toBeGreaterThan(0);

    // Before scrolling, below-the-fold sections haven't intersected yet.
    await expect(fadeIns.last()).not.toHaveClass(/is-visible/);

    await scrollThroughPage(page);

    for (let i = 0; i < count; i++) {
      await expect(fadeIns.nth(i)).toHaveClass(/is-visible/);
    }
  });
});
