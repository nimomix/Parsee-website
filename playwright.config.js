// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  reporter: [['list']],
  webServer: {
    command: 'python3 -m http.server 4173',
    url: 'http://localhost:4173/index.html',
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: 'http://localhost:4173',
  },
  expect: {
    toHaveScreenshot: {
      // Small enough to still tolerate anti-aliasing jitter between runs,
      // tight enough to catch a missing icon or broken section on a tall page.
      maxDiffPixelRatio: 0.005,
    },
  },
});
