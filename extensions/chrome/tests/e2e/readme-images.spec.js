import path from "node:path";
import { LANGUAGES } from "../chrome-messages.js";
import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  HEADLINE_FONT,
  LICHESS_GAME_URL,
  loadedPanel,
  setLichessAccessToken,
  test,
} from "./fixtures.js";
import { readFullBoardAnalytics, routeFinishedShowcase, routeShowcases } from "./showcase.js";

const HERO_URL = "https://readme.test/hero";

test.beforeEach(({ page }) => routeShowcases(page));

async function openChesscomPanel(page, api) {
  api.userAnalytics = { status: 200, body: readFullBoardAnalytics("chesscom-analytics.json") };
  await page.goto(CHESSCOM_GAME_URL);
  await expect(loadedPanel(page, "chesscom")).toBeVisible();
}

async function openLichessPanel(page, api, serviceWorker) {
  api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
  await setLichessAccessToken(serviceWorker);
  await page.goto(LICHESS_GAME_URL);
  await expect(loadedPanel(page, "lichess")).toBeVisible();
}

for (const language of LANGUAGES) {
  test.describe(`a whole Chess.com page in ${language}`, () => {
    test.use({ extensionLanguage: language, viewport: { width: 1280, height: 800 } });

    test.beforeEach(({ page }) => routeShowcases(page, language));

    test("with the panel open", async ({ page, api }) => {
      await openChesscomPanel(page, api);
      await expect(page).toHaveScreenshot(`chesscom-${language}.png`);
    });
  });
}

test("a whole Lichess page", async ({ page, api, serviceWorker }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openLichessPanel(page, api, serviceWorker);
  await expect(page).toHaveScreenshot("lichess-en.png");
});

test("close-up of the card after a game", async ({ page, serviceWorker, api }) => {
  api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
  await setLichessAccessToken(serviceWorker);
  await routeFinishedShowcase(page, serviceWorker);
  await page.goto(LICHESS_GAME_URL);

  await expect(page.locator(".ca_postgame").getByRole("link")).toBeVisible();
  await expect(page.locator(".ca_lichess")).toHaveScreenshot("postgame.png", { scale: "device" });
});

test("hero", async ({ page, serviceWorker, api }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openChesscomPanel(page, api);
  const chesscomPanel = await page.locator(".ca_chesscom__content").screenshot({ animations: "disabled" });
  await openLichessPanel(page, api, serviceWorker);
  const lichessPanel = await page.locator(".ca_lichess").screenshot({ animations: "disabled" });

  for (const [url, response] of [
    [HERO_URL, { path: fixture("pages", "readme-hero.html"), contentType: "text/html" }],
    ["**/icons/logo.png", { path: path.join(import.meta.dirname, "..", "..", "icons", "logo.png") }],
    ["**/fonts/archivo.woff2", { path: HEADLINE_FONT }],
    ["**/panels/chesscom.png", { body: chesscomPanel, contentType: "image/png" }],
    ["**/panels/lichess.png", { body: lichessPanel, contentType: "image/png" }],
  ]) {
    await page.route(url, (route) => route.fulfill(response));
  }
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto(HERO_URL);

  await expect(page).toHaveScreenshot("hero.png", { scale: "device" });
});

for (const { name, parts } of [
  { name: "results", parts: [".ca_chesscom__results", ".ca_facts"] },
  { name: "stands-out", parts: ["section:has(.ca_insight)"] },
  { name: "openings", parts: ["section:has(> .ca_openings)"] },
  { name: "endings", parts: ["section:has(> .ca_endings)"] },
  { name: "clock", parts: ["section:has(> .ca_clock)"] },
]) {
  test(`close-up of ${name}`, async ({ page, api }) => {
    await openChesscomPanel(page, api);
    await page.addStyleTag({
      content: `
        .ca_chesscom { bottom: auto }
        .ca_chesscom__content { padding: 20px }
        .ca_chesscom__content > header, .ca_chesscom__insights > :not(${parts.join(", ")}) { display: none }
      `,
    });

    await expect(page.locator(".ca_chesscom__content")).toHaveScreenshot(`${name}.png`, { scale: "device" });
  });
}
