// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..", "..", "..");
const FALLBACK = "@supports not (color: color-mix(in srgb, red, red))";
const STYLES = globSync(["extensions/chrome/src/**/*.css", "site/src/**/*.css"], { cwd: ROOT }).filter((file) =>
  readFileSync(path.join(ROOT, file), "utf8").includes("color-mix("),
);

const readRules = (css) =>
  Array.from(css.matchAll(/([^{};]+)\{([^{}]*)\}/g), ([, selector, body]) => ({
    selector: selector
      .replace(/:not\([^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim(),
    declarations: Array.from(body.matchAll(/([\w-]+):\s*([^;]+);/g), ([, property, value]) => ({ property, value })),
  }));

const nameOf = (selector, property) => (property.startsWith("--") ? property : `${selector} { ${property} }`);

test.each(STYLES)("%s has a plain colour for each mixed one, which Chrome 109 and 110 leave out", (file) => {
  const [css, fallback = ""] = readFileSync(path.join(ROOT, file), "utf8").split(FALLBACK);
  const plain = new Set(
    readRules(fallback).flatMap(({ selector, declarations }) =>
      declarations.map(({ property }) => nameOf(selector, property)),
    ),
  );
  const mixed = readRules(css).flatMap(({ selector, declarations }) =>
    declarations.filter(({ value }) => value.includes("color-mix(")).map(({ property }) => nameOf(selector, property)),
  );

  expect(mixed.length).toBeGreaterThan(0);
  expect(mixed.filter((name) => !plain.has(name))).toEqual([]);
});
