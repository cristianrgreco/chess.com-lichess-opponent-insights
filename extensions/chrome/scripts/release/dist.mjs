import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function listFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();
}

/**
 * A hash of everything that ships in the extension, ignoring the version in manifest.json, so two builds can be
 * compared to tell whether there is anything new to release.
 */
export function hashDist(dir) {
  const hash = createHash("sha256");
  for (const file of listFiles(dir)) {
    let contents = fs.readFileSync(path.join(dir, file));
    if (file === "manifest.json") {
      const { version, ...manifest } = JSON.parse(contents);
      contents = Buffer.from(JSON.stringify(manifest));
    }
    hash.update(`${file}\0${contents.length}\0`).update(contents);
  }
  return hash.digest("hex");
}

export function setDistVersion(dir, version) {
  const manifestPath = path.join(dir, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, version }, null, 2) + "\n");
}
