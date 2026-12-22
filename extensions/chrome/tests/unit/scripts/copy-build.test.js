// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { copyBuildAsVersion, versionAt } from "../../../scripts/copy-build.mjs";

let dir;
let build;
let destination;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "copy-build-"));
  build = path.join(dir, "dist");
  destination = path.join(dir, "extension");
  fs.mkdirSync(build);
  fs.writeFileSync(
    path.join(build, "manifest.json"),
    JSON.stringify({ version: "1.6.0", background: { service_worker: "service-worker-loader.js", type: "module" } }),
  );
  fs.writeFileSync(path.join(build, "service-worker-loader.js"), "import './assets/main.js';");
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true });
});

function readManifest() {
  return JSON.parse(fs.readFileSync(path.join(destination, "manifest.json"), "utf8"));
}

test("gives the copy the version, and its background script a name with it", () => {
  copyBuildAsVersion("0.0.1.2", build, destination);

  expect(readManifest()).toEqual({
    version: "0.0.1.2",
    background: { service_worker: "service-worker-0.0.1.2.js", type: "module" },
  });
  expect(fs.readFileSync(path.join(destination, "service-worker-0.0.1.2.js"), "utf8")).toBe(
    "import './assets/main.js';",
  );
});

test("leaves nothing of the previous copy behind", () => {
  copyBuildAsVersion("0.0.1.2", build, destination);
  copyBuildAsVersion("0.0.1.3", build, destination);

  expect(fs.readdirSync(destination).sort()).toEqual(["manifest.json", "service-worker-0.0.1.3.js"]);
});

test("gives each second its own version, within Chrome's limit of 65535 a part", () => {
  const start = 65535_000;

  expect(versionAt(start)).toBe("0.0.0.65535");
  expect(versionAt(start + 1000)).toBe("0.0.1.0");
  expect(versionAt(Date.UTC(2026, 11, 22))).toMatch(/^0\.0\.\d{1,5}\.\d{1,5}$/);
});
