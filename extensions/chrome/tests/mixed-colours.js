import { globSync, readFileSync } from "node:fs";
import path from "node:path";

const FALLBACK = "@supports not (color: color-mix(in srgb, red, red))";
const IS_LOST_WITHOUT_MIXING = /color-mix\(.*var\(/;

const readRules = (css) =>
  Array.from(css.matchAll(/([^{};]+)\{([^{}]*)\}/g), ([, selector, body]) => ({
    selector: selector
      .replace(/:not\([^)]*\)/g, "")
      .replace(/\s+/g, " ")
      .trim(),
    declarations: Array.from(body.matchAll(/([\w-]+):\s*([^;]+);/g), ([, property, value]) => ({ property, value })),
  }));

const namesIn = (css, isWanted = () => true) =>
  readRules(css).flatMap(({ selector, declarations }) =>
    declarations
      .filter(({ value }) => isWanted(value))
      .map(({ property }) => (property.startsWith("--") ? property : `${selector} { ${property} }`)),
  );

export function findColoursWithoutFallback(folder) {
  return globSync("**/*.css", { cwd: folder }).flatMap((file) => {
    const [css, fallback = ""] = readFileSync(path.join(folder, file), "utf8").split(FALLBACK);
    const plain = new Set(namesIn(fallback));
    return namesIn(css, (value) => IS_LOST_WITHOUT_MIXING.test(value))
      .filter((name) => !plain.has(name))
      .map((name) => `${file}: ${name}`);
  });
}
