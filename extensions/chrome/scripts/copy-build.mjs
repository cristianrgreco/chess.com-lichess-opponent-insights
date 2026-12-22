import fs from "node:fs";
import path from "node:path";
import { setDistVersion } from "./release/dist.mjs";

export function versionAt(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `0.0.${Math.floor(seconds / 65536)}.${seconds % 65536}`;
}

export function copyBuildAsVersion(version, build, destination) {
  fs.rmSync(destination, { recursive: true, force: true });
  fs.cpSync(build, destination, { recursive: true });
  renameServiceWorker(destination, `service-worker-${version}.js`);
  setDistVersion(destination, version);
}

function renameServiceWorker(dir, name) {
  const manifestPath = path.join(dir, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  fs.renameSync(path.join(dir, manifest.background.service_worker), path.join(dir, name));
  const background = { ...manifest.background, service_worker: name };
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, background }, null, 2) + "\n");
}
