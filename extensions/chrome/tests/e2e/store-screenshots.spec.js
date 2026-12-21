import { readMessages } from "../chrome-messages.js";
import path from "node:path";
import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  LICHESS_GAME_URL,
  loadedPanel,
  setLichessAccessToken,
  test,
} from "./fixtures.js";
import { readFullBoardAnalytics, routeFinishedShowcase, routeShowcases } from "./showcase.js";

for (const language of ["en", "ru"]) {
  test.describe(language, () => {
    test.use({ extensionLanguage: language });
    const messages = readMessages(language);
    const screenshot = (name) => [language, "screenshots", `${name}.png`];

    test.beforeEach(({ page }) => routeShowcases(page, language));

    test("Chess.com", async ({ page, api }) => {
      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("chesscom-analytics.json") };
      await page.goto(CHESSCOM_GAME_URL);

      await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "true");
      await expect(page).toHaveScreenshot(screenshot("1-chesscom"));
    });

    for (const { name, tab } of [
      { name: "2-lichess-results", tab: "results" },
      { name: "4-lichess-openings", tab: "openings" },
      { name: "5-lichess-clock", tab: "clock" },
    ]) {
      test(`Lichess ${tab}`, async ({ page, serviceWorker, api }) => {
        api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
        await setLichessAccessToken(serviceWorker);
        await page.goto(LICHESS_GAME_URL);
        await page.getByRole("tab", { name: messages[tab].message }).click();
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.activeElement.blur());

        await expect(loadedPanel(page, "lichess")).toBeVisible();
        await expect(page).toHaveScreenshot(screenshot(name));
      });
    }

    test("Lichess after the game", async ({ page, serviceWorker, api }) => {
      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
      await setLichessAccessToken(serviceWorker);
      await routeFinishedShowcase(page, serviceWorker, language);
      await page.goto(LICHESS_GAME_URL);

      await expect(page.locator(".ca_postgame").getByRole("link")).toBeVisible();
      await expect(page).toHaveScreenshot(screenshot("3-lichess-postgame"));
    });
  });
}

test("small promo tile", async ({ page }) => {
  const tileUrl = "https://promo.test/tile";
  await page.route(tileUrl, (route) =>
    route.fulfill({ path: fixture("pages", "promo-tile.html"), contentType: "text/html" }),
  );
  await page.route("https://promo.test/icons/logo.png", (route) =>
    route.fulfill({ path: path.join(import.meta.dirname, "..", "..", "icons", "logo.png") }),
  );
  await page.setViewportSize({ width: 440, height: 280 });
  await page.goto(tileUrl);

  await expect(page.locator(".board i")).toHaveCount(64);
  await expect(page).toHaveScreenshot(["promo", "small-tile.png"]);
});
