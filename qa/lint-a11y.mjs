// axe-core accessibility pass: img alt text, heading order, landmark roles,
// and (in the dark color scheme) color-contrast for the dark-mode CSS variables.
// Run with: npm run lint:a11y
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const axeSource = await readFile(
  path.join(rootDir, "node_modules/axe-core/axe.min.js"),
  "utf8",
);
const pages = ["index.html", "privacy.html"];

// Structural rules checked in both color schemes (these are axe-core rule
// IDs, not tags — landmark coverage is several distinct rules).
const structuralRules = [
  "image-alt",
  "input-image-alt",
  "heading-order",
  "region",
  "landmark-one-main",
  "landmark-no-duplicate-main",
  "landmark-unique",
];
// Rule scope requested by the ticket is dark-mode CSS variables specifically,
// so color-contrast only runs against the dark color scheme (the light-mode
// values share brand colors that are a separate design decision).
const colorSchemes = [
  { name: "light", rules: structuralRules },
  { name: "dark", rules: [...structuralRules, "color-contrast"] },
];

let hadViolations = false;

const browser = await puppeteer.launch({ headless: "new" });

try {
  for (const page of pages) {
    const filePath = path.join(rootDir, page);
    const fileUrl = `file://${filePath}`;

    for (const scheme of colorSchemes) {
      const tab = await browser.newPage();
      await tab.emulateMediaFeatures([
        { name: "prefers-color-scheme", value: scheme.name },
      ]);
      await tab.goto(fileUrl, { waitUntil: "load" });
      await tab.evaluate(axeSource);

      const results = await tab.evaluate(async (rules) => {
        // eslint-disable-next-line no-undef
        return await axe.run(document, { runOnly: { type: "rule", values: rules } });
      }, scheme.rules);

      await tab.close();

      const label = `${page} [${scheme.name}]`;

      if (results.violations.length === 0) {
        console.log(`${label}: OK (${scheme.rules.join(", ")})`);
      } else {
        hadViolations = true;
        console.log(`${label}: ${results.violations.length} violation(s)`);
        for (const violation of results.violations) {
          console.log(`  [${violation.impact}] ${violation.id} — ${violation.help}`);
          for (const node of violation.nodes) {
            console.log(`    ${node.target.join(" ")}`);
            console.log(`    ${node.failureSummary.replace(/\n/g, "\n    ")}`);
          }
        }
      }

      // "incomplete" = axe couldn't auto-determine pass/fail (e.g. a single
      // decorative character where it can't tell if contrast matters) — needs
      // a human look, but doesn't block the build like a confirmed violation.
      if (results.incomplete.length > 0) {
        console.log(`${label}: ${results.incomplete.length} needs manual review`);
        for (const item of results.incomplete) {
          console.log(`  [review] ${item.id} — ${item.help}`);
          for (const node of item.nodes) {
            console.log(`    ${node.target.join(" ")}`);
          }
        }
      }
    }
  }
} finally {
  await browser.close();
}

if (hadViolations) {
  console.error("\nAccessibility check failed.");
  process.exit(1);
} else {
  console.log("\nAccessibility check passed for all pages.");
}
