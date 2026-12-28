import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../manifest.json" with { type: "json" };

const IN_THE_PAGE = "src/chesscom/page-board.iife.js";
const ENTRIES = [
  ...manifest.content_scripts.flatMap(({ js }) => js).filter((file) => file !== IN_THE_PAGE),
  manifest.background.service_worker,
  "src/offscreen/main.js",
];

test.each(ENTRIES)("%s adds what older browsers lack before it loads anything else", (file) => {
  const code = readFileSync(path.resolve(import.meta.dirname, "..", "..", file), "utf8");

  expect(code).toMatch(/^import "@\/polyfills\.js";\n/);
});

test("adds what older browsers lack", () => {
  expect([1, 2, 3].toReversed()).toEqual([3, 2, 1]);
  expect([3, 1, 2].toSorted((a, b) => a - b)).toEqual([1, 2, 3]);
  expect(Map.groupBy([1, 2, 3], (number) => number % 2)).toEqual(
    new Map([
      [1, [1, 3]],
      [0, [2]],
    ]),
  );
});
