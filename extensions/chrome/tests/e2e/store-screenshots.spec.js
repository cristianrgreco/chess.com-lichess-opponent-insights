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

test.beforeEach(async ({ page }) => {
  await page.route("**/showcase.js", (route) => route.fulfill({ path: fixture("pages", "showcase.js") }));
  await page.route(CHESSCOM_GAME_URL, (route) =>
    route.fulfill({ path: fixture("pages", "chesscom-showcase.html"), contentType: "text/html" }),
  );
  await page.route(LICHESS_GAME_URL, (route) =>
    route.fulfill({ path: fixture("pages", "lichess-showcase.html"), contentType: "text/html" }),
  );
});

test("Chess.com", async ({ page, api }) => {
  api.userAnalytics = { status: 200, body: readAnalytics("chesscom-analytics.json") };
  await page.goto(CHESSCOM_GAME_URL);

  await expect(page.getByText("What stands out")).toBeVisible();
  await expect(page).toHaveScreenshot("1-chesscom.png");
});

for (const { name, tab } of [
  { name: "2-lichess-results", tab: "Results" },
  { name: "3-lichess-openings", tab: "Openings" },
  { name: "4-lichess-endings", tab: "Endings" },
  { name: "5-lichess-clock", tab: "Clock" },
]) {
  test(`Lichess ${tab.toLowerCase()}`, async ({ page, serviceWorker, api }) => {
    api.userAnalytics = { status: 200, body: readAnalytics("lichess-analytics.json") };
    await setLichessAccessToken(serviceWorker);
    await page.goto(LICHESS_GAME_URL);
    await page.getByRole("tab", { name: tab }).click();
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.activeElement.blur());

    await expect(page.locator(".ca_insight")).toBeVisible();
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
}
