// W3C-style HTML markup validation for the static pages.
// Run with: npm run lint:html
import { HtmlValidate, formatterFactory } from "html-validate";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pages = ["index.html", "privacy.html"];

const htmlvalidate = new HtmlValidate({
  extends: ["html-validate:recommended"],
  rules: {
    // Lowercase `<!doctype html>` is valid HTML5 and accepted by the real W3C
    // validator; this rule is a style preference, not a validity check.
    "doctype-style": "off",
  },
});

let hadErrors = false;

for (const page of pages) {
  const filePath = path.join(rootDir, page);
  const source = await readFile(filePath, "utf8");
  const report = await htmlvalidate.validateString(source, filePath);

  if (!report.valid) {
    hadErrors = true;
  }

  const formatter = formatterFactory("codeframe");
  const output = formatter(report.results);
  if (output.trim()) {
    console.log(output);
  } else {
    console.log(`${page}: OK`);
  }
}

if (hadErrors) {
  console.error("\nHTML validation failed.");
  process.exit(1);
} else {
  console.log("\nHTML validation passed for all pages.");
}
