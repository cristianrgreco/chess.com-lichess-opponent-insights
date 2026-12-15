#!/usr/bin/env node
import fs from "node:fs";
import { ChromeWebStore } from "./chrome-web-store.mjs";
import { setDistVersion } from "./dist.mjs";

function store() {
  return new ChromeWebStore({
    publisherId: process.env.CWS_PUBLISHER_ID,
    extensionId: process.env.CWS_EXTENSION_ID,
    accessToken: process.env.CWS_ACCESS_TOKEN,
  });
}

const commands = {
  "set-version": async (dir, version) => setDistVersion(dir, version),

  "version-in-review": async () => {
    const version = await store().fetchVersionInReview();
    if (version) {
      console.log(version);
    }
  },

  upload: async (zipPath) => {
    const chromeWebStore = store();
    await refuseWhileInReview(chromeWebStore);
    await upload(chromeWebStore, zipPath);
  },

  submit: async () => {
    const chromeWebStore = store();
    await refuseWhileInReview(chromeWebStore);
    await submit(chromeWebStore);
  },

  publish: async (zipPath) => {
    const chromeWebStore = store();
    await refuseWhileInReview(chromeWebStore);
    await upload(chromeWebStore, zipPath);
    await submit(chromeWebStore);
  },
};

async function refuseWhileInReview(chromeWebStore) {
  const versionInReview = await chromeWebStore.fetchVersionInReview();
  if (versionInReview) {
    throw new Error(`Version ${versionInReview} is still in review. Re-run this job once the review is done.`);
  }
}

async function upload(chromeWebStore, zipPath) {
  const { crxVersion } = await chromeWebStore.upload(fs.readFileSync(zipPath));
  console.log(`Uploaded version ${crxVersion}`);
}

async function submit(chromeWebStore) {
  const { state, warningInfo } = await chromeWebStore.publish();
  console.log(`Submitted for publishing: ${state}`);
  for (const warning of warningInfo?.warnings ?? []) {
    console.log(`::warning title=Chrome Web Store::${warning.reason}: ${warning.description}`);
  }
}

const [command, ...args] = process.argv.slice(2);
if (!commands[command]) {
  console.error(`Usage: cli.mjs <${Object.keys(commands).join("|")}> ...`);
  process.exit(2);
}
await commands[command](...args);
