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

export function hashDist(dir) {
  const hash = createHash("sha256");
  for (const file of listFiles(dir)) {
    let contents = fs.readFileSync(path.join(dir, file));
    if (file === "manifest.json") {
      const manifest = JSON.parse(contents);
      delete manifest.version;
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
