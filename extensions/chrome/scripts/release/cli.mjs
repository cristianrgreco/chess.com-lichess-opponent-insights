#!/usr/bin/env node
import fs from "node:fs";
import { ChromeWebStore } from "./chrome-web-store.mjs";
import { hashDist, setDistVersion } from "./dist.mjs";
import { nextVersion } from "./version.mjs";

function store() {
  return new ChromeWebStore({
    publisherId: process.env.CWS_PUBLISHER_ID,
    extensionId: process.env.CWS_EXTENSION_ID,
    accessToken: process.env.CWS_ACCESS_TOKEN,
  });
}

const commands = {
  "dist-hash": async (dir) => console.log(hashDist(dir)),

  "next-version": async (manifestPath) => {
    const { version } = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const storeVersions = await store().fetchVersions();
    console.error(
      `manifest.json version: ${version}, Chrome Web Store versions: ${storeVersions.join(", ") || "none"}`,
    );
    console.log(nextVersion(version, storeVersions));
  },

  "set-version": async (dir, version) => setDistVersion(dir, version),

  "version-in-review": async () => {
    const version = await store().fetchVersionInReview();
    if (version) {
      console.log(version);
    }
  },

  publish: async (zipPath) => {
    const chromeWebStore = store();
    const { crxVersion } = await chromeWebStore.upload(fs.readFileSync(zipPath));
    console.log(`Uploaded version ${crxVersion}`);
    const { state, warningInfo } = await chromeWebStore.publish();
    console.log(`Submitted for publishing: ${state}`);
    for (const warning of warningInfo?.warnings ?? []) {
      console.log(`::warning title=Chrome Web Store::${warning.reason}: ${warning.description}`);
    }
  },
};

const [command, ...args] = process.argv.slice(2);
if (!commands[command]) {
  console.error(`Usage: cli.mjs <${Object.keys(commands).join("|")}> ...`);
  process.exit(2);
}
await commands[command](...args);
