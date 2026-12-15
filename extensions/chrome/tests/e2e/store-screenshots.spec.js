import { readMessages } from "../chrome-messages.js";
import fs from "node:fs";
import path from "node:path";
import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  LICHESS_GAME_URL,
  readJson,
  setLichessAccessToken,
  test,
} from "./fixtures.js";

const FULL_BOARD = 64;

function readAnalytics(file) {
  const analytics = readJson("data", file);
  const { stats, openings, results } = analytics.games;
  openings[0].insights.totals.win += FULL_BOARD - stats.numberOfGames;
  stats.numberOfGames = FULL_BOARD;
  while (results.length < FULL_BOARD) {
    results.splice(results.length - 8 * (FULL_BOARD - results.length), 0, "win");
  }
  return analytics;
}

const PAGE_TEXT = {
  "chesscom-showcase.html": {
    ru: [
      ['lang="en"', 'lang="ru"'],
      ["<h2>London System</h2>", "<h2>Лондонская система</h2>"],
    ],
  },
  "lichess-showcase.html": {
    ru: [
      ['lang="en"', 'lang="ru"'],
      ["5+0 • Rated • <span>Blitz</span>", "5+0 • Рейтинговая • <span>Блиц</span>"],
      ["<p>Chat room</p>", "<p>Чат</p>"],
      ["</b> Good luck!</p>", "</b> Удачи!</p>"],
      ["</b> You too</p>", "</b> И тебе</p>"],
    ],
  },
};

function showcase(file, language) {
  const html = fs.readFileSync(fixture("pages", file), "utf8");
  return (PAGE_TEXT[file][language] ?? []).reduce((page, [english, translated]) => {
    if (!page.includes(english)) {
      throw new Error(`"${english}" isn't in ${file}`);
    }
    return page.replace(english, translated);
  }, html);
}

for (const language of ["en", "ru"]) {
  test.describe(language, () => {
    test.use({ extensionLanguage: language });
    const messages = readMessages(language);
    const screenshot = (name) => [language, "screenshots", `${name}.png`];

    test.beforeEach(async ({ page }) => {
      await page.route("**/showcase.js", (route) => route.fulfill({ path: fixture("pages", "showcase.js") }));
      await page.route(CHESSCOM_GAME_URL, (route) =>
        route.fulfill({ body: showcase("chesscom-showcase.html", language), contentType: "text/html" }),
      );
      await page.route(LICHESS_GAME_URL, (route) =>
        route.fulfill({ body: showcase("lichess-showcase.html", language), contentType: "text/html" }),
      );
    });

    test("Chess.com", async ({ page, api }) => {
      api.userAnalytics = { status: 200, body: readAnalytics("chesscom-analytics.json") };
      await page.goto(CHESSCOM_GAME_URL);

      await expect(page.getByText(messages.standsOut.message)).toBeVisible();
      await expect(page).toHaveScreenshot(screenshot("1-chesscom"));
    });

    for (const { name, tab } of [
      { name: "2-lichess-results", tab: "results" },
      { name: "3-lichess-openings", tab: "openings" },
      { name: "4-lichess-endings", tab: "endings" },
      { name: "5-lichess-clock", tab: "clock" },
    ]) {
      test(`Lichess ${tab}`, async ({ page, serviceWorker, api }) => {
        api.userAnalytics = { status: 200, body: readAnalytics("lichess-analytics.json") };
        await setLichessAccessToken(serviceWorker);
        await page.goto(LICHESS_GAME_URL);
        await page.getByRole("tab", { name: messages[tab].message }).click();
        await page.mouse.move(0, 0);
        await page.evaluate(() => document.activeElement.blur());

        await expect(page.locator(".ca_insight")).toBeVisible();
        await expect(page).toHaveScreenshot(screenshot(name));
      });
    }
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
