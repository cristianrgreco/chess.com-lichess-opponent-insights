// @vitest-environment node
import path from "node:path";
import { findColoursWithoutFallback } from "@extension/tests/mixed-colours.js";

test("has a plain colour for each mixed one, which Chrome 109 and 110 can't show", () => {
  expect(findColoursWithoutFallback(path.resolve(import.meta.dirname, "..", "..", "src"))).toEqual([]);
});
