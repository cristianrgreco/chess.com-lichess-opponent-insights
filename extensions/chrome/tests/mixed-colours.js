import { globSync, readFileSync } from "node:fs";
import path from "node:path";

const FALLBACK = "@supports not (color: color-mix(in srgb, red, red))";
const IS_LOST_WITHOUT_MIXING = /color-mix\(.*var\(/;
const IS_NEWER_THAN_MIXING = /light-dark\(|\(from /;

function takeOutFallbacks(css) {
  const start = css.indexOf(FALLBACK);
  if (start === -1) return { rest: css, fallbacks: "" };
  const open = css.indexOf("{", start + FALLBACK.length);
  let end = open + 1;
  for (let depth = 1; depth > 0; end++) depth += { "{": 1, "}": -1 }[css[end]] ?? 0;
  const { rest, fallbacks } = takeOutFallbacks(css.slice(end));
  return { rest: css.slice(0, start) + rest, fallbacks: css.slice(open + 1, end - 1) + fallbacks };
}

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
    declarations.filter(({ value }) => isWanted(value)).map(({ property }) => `${selector} { ${property} }`),
  );

export function findColoursWithoutFallback(folder) {
  return globSync("**/*.css", { cwd: folder }).flatMap((file) => {
    const { rest, fallbacks } = takeOutFallbacks(readFileSync(path.join(folder, file), "utf8"));
    const plain = new Set(namesIn(fallbacks));
    return [
      ...namesIn(rest, (value) => IS_LOST_WITHOUT_MIXING.test(value)).filter((name) => !plain.has(name)),
      ...namesIn(rest, (value) => IS_NEWER_THAN_MIXING.test(value)),
    ].map((name) => `${file}: ${name}`);
  });
}
