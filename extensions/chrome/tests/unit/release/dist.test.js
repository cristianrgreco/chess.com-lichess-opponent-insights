// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setDistVersion } from "../../../scripts/release/dist.mjs";

let dir;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "dist-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true });
});

test("sets the manifest version", () => {
  const manifestPath = path.join(dir, "manifest.json");
  fs.writeFileSync(manifestPath, JSON.stringify({ name: "extension", version: "1.6.0" }));

  setDistVersion(dir, "1.6.1");

  expect(JSON.parse(fs.readFileSync(manifestPath, "utf8"))).toEqual({ name: "extension", version: "1.6.1" });
});
