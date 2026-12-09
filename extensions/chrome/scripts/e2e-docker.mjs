#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("@playwright/test/package.json");
const image = `mcr.microsoft.com/playwright:v${version}-noble`;

const result = spawnSync(
  "docker",
  [
    "run",
    "--rm",
    "--init",
    "--ipc=host",
    "--platform=linux/arm64",
    "--volume",
    `${process.cwd()}:/work`,
    "--workdir",
    "/work",
    "--env",
    "CI",
    "--env",
    "LICHESS_PAT",
    image,
    "npx",
    "playwright",
    "test",
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
