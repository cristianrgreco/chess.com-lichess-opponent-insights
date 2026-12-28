import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { REPO } from "../show-before-after/build-version.mjs";

const { chromium } = createRequire(path.join(REPO, "site/package.json"))("@playwright/test");

const PICTURES_ON_A_SHEET = 6;
const WIDTH = 1800;

const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

const draw = (states, folder) => `<!doctype html>
<style>
  body { margin: 0; padding: 16px; background: #777; font: 16px system-ui; }
  main { display: grid; grid-template-columns: repeat(${Math.min(3, states.length)}, 1fr); gap: 16px; align-items: start; }
  figure { margin: 0; }
  figcaption { padding: 4px 0; color: #fff; }
  img { max-width: 100%; max-height: 1300px; }
</style>
<main>${states
  .map(
    ({ name, look, file }) =>
      `<figure><figcaption>${escape(`${name}: ${look}`)}</figcaption><img src="${pathToFileURL(path.join(folder, "pictures", file))}"></figure>`,
  )
  .join("")}</main>`;

export async function drawSheets(states, folder) {
  const sheets = path.join(folder, "sheets");
  mkdirSync(sheets, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: WIDTH, height: 800 } });
  const byLook = Map.groupBy(
    states.toSorted((a, b) => a.name.localeCompare(b.name)),
    ({ look }) => look,
  );
  const source = path.join(sheets, "sheet.html");
  for (const [look, inLook] of byLook) {
    for (let i = 0; i < inLook.length; i += PICTURES_ON_A_SHEET) {
      writeFileSync(source, draw(inLook.slice(i, i + PICTURES_ON_A_SHEET), folder));
      await page.goto(pathToFileURL(source).href);
      const number = String(i / PICTURES_ON_A_SHEET + 1).padStart(2, "0");
      await page.screenshot({ path: path.join(sheets, `${look.replaceAll(", ", "-")}-${number}.png`), fullPage: true });
    }
  }
  rmSync(source, { force: true });
  await browser.close();
}
