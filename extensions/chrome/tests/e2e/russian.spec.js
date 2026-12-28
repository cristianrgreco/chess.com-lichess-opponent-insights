import { createAnalyticsWithoutGames } from "../analytics.js";
import { CHESSCOM_GAME_URL, expect, fact, loadedPanel, readJson, setLichessAccessToken, test } from "./fixtures.js";
import { openLichessGame } from "./games.js";

const TABS = [
  { name: "Итоги", screenshot: "results" },
  { name: "Дебюты", screenshot: "openings" },
  { name: "Концовки", screenshot: "endings" },
  { name: "Часы", screenshot: "clock" },
];

test.use({ extensionLanguage: "ru" });

test("shows insights about the opponent on Chess.com", async ({ page, api }) => {
  api.userAnalytics = { status: 200, body: readJson("data", "chesscom-analytics.json") };
  const release = api.hold();
  await page.goto(CHESSCOM_GAME_URL);
  const panel = page.locator(".ca_chesscom");
  await page.getByRole("button", { name: "Показать аналитику игрока OpponentName" }).click();
  await expect(panel.getByRole("status")).toHaveText("Ищем партии соперника");

  release();

  await expect(panel.getByText("Последние 60 партий в блиц за белых")).toBeVisible();
  await expect(panel.getByRole("img", { name: "32 победы, 4 ничьи, 24 поражения" })).toBeVisible();
  await expect(fact(panel, "Отключения")).toHaveText("1,7%");
  await expect(panel).toHaveAttribute("lang", "ru");
  await expect(panel).toHaveScreenshot("chesscom.png");
});

test("shows what went wrong on Chess.com", async ({ page, api }) => {
  api.userAnalytics = { status: 500, body: {} };
  await page.goto(CHESSCOM_GAME_URL);
  await page.getByRole("button", { name: "Показать аналитику игрока OpponentName" }).click();

  const panel = page.locator(".ca_chesscom");
  await expect(panel.getByRole("alert")).toContainText("Не удалось загрузить партии соперника.");
  await expect(panel).toHaveScreenshot("chesscom-error.png");
});

test("says so when there are no games on Chess.com", async ({ page, api }) => {
  const analytics = readJson("data", "chesscom-analytics.json");
  api.userAnalytics = {
    status: 200,
    body: {
      ...analytics,
      games: createAnalyticsWithoutGames().games,
      performance: { ...analytics.performance, currentWinningStreak: 0, currentLosingStreak: 0, tilt: false },
    },
  };
  await page.goto(CHESSCOM_GAME_URL);

  const panel = page.locator(".ca_chesscom");
  await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "false");
  await panel.locator(".ca_chesscom__handle").click();
  await expect(panel.getByText("Нет недавних партий в блиц за белых")).toBeInViewport();
  await expect(panel).toHaveScreenshot("chesscom-no-games.png");
});

for (const width of [222, 340]) {
  test.describe(`Lichess at ${width}px`, () => {
    test.beforeEach(({ api }) => {
      api.userAnalytics = { status: 200, body: readJson("data", "lichess-analytics.json") };
    });

    test("shows insights about the opponent in every tab", async ({ page, api, serviceWorker }) => {
      const release = api.hold();
      await setLichessAccessToken(serviceWorker);
      await openLichessGame(page, { width });
      const panel = page.locator(".ca_lichess");
      await expect(panel.getByRole("status")).toHaveText("Ищем партии соперника");

      release();
      await expect(panel.getByText("За 60 партий")).toBeVisible();

      for (const { name, screenshot } of TABS) {
        await page.getByRole("tab", { name }).click();
        await expect(panel).toHaveScreenshot(`lichess-${screenshot}-${width}.png`);
      }
    });

    test("asks the player to connect", async ({ page }) => {
      await openLichessGame(page, { width });

      const panel = page.locator(".ca_lichess");
      await expect(panel.getByRole("button", { name: "Подключить Lichess" })).toBeVisible();
      await expect(panel).toHaveScreenshot(`lichess-sign-in-${width}.png`);
    });

    test("shows what went wrong", async ({ page, api, serviceWorker }) => {
      api.userAnalytics = { status: 500, body: {} };
      await setLichessAccessToken(serviceWorker);
      await openLichessGame(page, { width });

      const panel = page.locator(".ca_lichess");
      await expect(panel.getByRole("alert")).toContainText("Не удалось загрузить партии соперника.");
      await expect(panel).toHaveScreenshot(`lichess-error-${width}.png`);
    });
  });
}
