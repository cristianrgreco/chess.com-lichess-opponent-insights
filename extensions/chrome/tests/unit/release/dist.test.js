// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { hashDist, setDistVersion } from "../../../scripts/release/dist.mjs";

let dir;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "dist-"));
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ name: "extension", version: "1.6.0" }));
  fs.writeFileSync(path.join(dir, "assets", "main.js"), "console.log('hello')");
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true });
});

test("hashes the same contents the same way", () => {
  expect(hashDist(dir)).toMatch(/^[0-9a-f]{64}$/);
  expect(hashDist(dir)).toEqual(hashDist(dir));
});

test("ignores the version", () => {
  const before = hashDist(dir);

  setDistVersion(dir, "1.6.1");

  expect(hashDist(dir)).toEqual(before);
  expect(JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"))).toEqual({
    name: "extension",
    version: "1.6.1",
  });
});

test.each([
  ["a file changes", () => fs.writeFileSync(path.join(dir, "assets", "main.js"), "console.log('bye')")],
  ["a file is added", () => fs.writeFileSync(path.join(dir, "assets", "other.js"), "")],
  ["a file is renamed", () => fs.renameSync(path.join(dir, "assets", "main.js"), path.join(dir, "assets", "main2.js"))],
  [
    "the rest of the manifest changes",
    () => fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ name: "renamed", version: "1.6.0" })),
  ],
])("changes when %s", (_, change) => {
  const before = hashDist(dir);

  change();

  expect(hashDist(dir)).not.toEqual(before);
});
