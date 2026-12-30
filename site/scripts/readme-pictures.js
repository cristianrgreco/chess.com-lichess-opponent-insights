import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const site = path.resolve(import.meta.dirname, "..");
const read = (...parts) => readFileSync(path.join(site, ...parts));
const save = (name) => path.join(site, "readme", `${name}.png`);
const [example] = JSON.parse(read("src", "pages", "examples.json"));
const FONT = path.join("node_modules", "@fontsource-variable", "archivo", "files", "archivo-latin-wght-normal.woff2");
const STORE_PICTURES = path.join("..", "extensions", "chrome", "tests", "e2e", "pages", "website");
const ORIGIN = "http://readme.test";
const PORT = 5183;

const server = await preview({ preview: { port: PORT, strictPort: true } });
const browser = await chromium.launch();

async function takeGame() {
  const page = await browser.newPage({
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
    locale: "en-GB",
  });
  await page.goto(example.address);
  await page.locator(".moments").waitFor({ timeout: 60_000 });
  await page.locator(".moments__note").waitFor({ state: "detached", timeout: 60_000 });
  await page.screenshot({ path: save("game") });
}

async function takeParts() {
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.route(`${ORIGIN}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/")
      return route.fulfill({ contentType: "text/html", body: read("scripts", "readme-pictures.html") });
    if (pathname === "/font.woff2") return route.fulfill({ contentType: "font/woff2", body: read(FONT) });
    const folder = pathname.startsWith("/website/") ? STORE_PICTURES : "public";
    return route.fulfill({ contentType: "image/png", body: read(folder, path.basename(pathname)) });
  });
  await page.goto(ORIGIN, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  for (const name of ["website-badge", "practice", "play-again"]) {
    await page.locator(`#${name}`).screenshot({ path: save(name) });
  }
}

try {
  await Promise.all([takeGame(), takeParts()]);
} finally {
  await browser.close();
  await server.close();
}
