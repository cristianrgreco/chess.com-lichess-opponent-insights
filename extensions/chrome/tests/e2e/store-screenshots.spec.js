import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  LICHESS_GAME_URL,
  readJson,
  setLichessAccessToken,
  test,
} from "./fixtures.js";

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
  api.userAnalytics = { status: 200, body: readJson("data", "chesscom-analytics.json") };
  await page.goto(CHESSCOM_GAME_URL);

  await expect(page.getByText("What stands out")).toBeVisible();
  await expect(page).toHaveScreenshot("1-chesscom.png");
});

test.describe("Lichess", () => {
  test.beforeEach(({ api }) => {
    api.userAnalytics = { status: 200, body: readJson("data", "lichess-analytics.json") };
  });

  test("signing in", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);

    await expect(page.getByRole("button", { name: "Connect with Lichess" })).toBeVisible();
    await expect(page).toHaveScreenshot("5-lichess-sign-in.png");
  });

  for (const { name, tab, theme } of [
    { name: "2-lichess-results", tab: "Results", theme: "dark" },
    { name: "3-lichess-openings", tab: "Openings", theme: "dark" },
    { name: "4-lichess-clock", tab: "Clock", theme: "light" },
  ]) {
    test(`${tab} in the ${theme} theme`, async ({ page, serviceWorker }) => {
      await setLichessAccessToken(serviceWorker);
      await page.goto(LICHESS_GAME_URL);
      await page.evaluate((className) => (document.documentElement.className = className), theme);
      await page.getByRole("tab", { name: tab }).click();
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.activeElement.blur());

      await expect(page.locator(".ca_insight")).toBeVisible();
      await expect(page).toHaveScreenshot(`${name}.png`);
    });
  }
});
