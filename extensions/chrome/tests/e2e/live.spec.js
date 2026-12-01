import {
  CHESSCOM_GAME_URL,
  expect,
  LICHESS_GAME_URL,
  routeModifiedPage,
  setLichessAccessToken,
  test,
} from "./fixtures.js";

/*
 * Live tests: the built extension against the real, deployed API, which calls the real Chess.com and Lichess APIs.
 * Only the host game page is stubbed. They check that everything works together for real, so they're run on a
 * schedule and after deployments (`npm run test:e2e:live`) rather than on every change, and assert on the shape of
 * what's shown rather than exact values, which change as people play.
 */
test.describe("@live", () => {
  test.use({ mockApi: false });
  test.describe.configure({ timeout: 60_000 });

  test("shows insights for a real Chess.com player", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace(">OpponentName</span>", ">Hikaru</span>"),
    );
    await page.goto(CHESSCOM_GAME_URL);

    const panel = page.locator(".ca_chesscom");
    await expect(panel.locator(".ca_elo_range_current_value")).toHaveText(/^\d{3,4}$/, { timeout: 30_000 });
    await expect(panel.locator(".ca_elo_range_lowest_value")).toHaveText(/^\d{3,4}$/);
    await expect(panel.locator(".ca_elo_range_highest_value")).toHaveText(/^\d{3,4}$/);
    await expect(panel.locator(".ca_disconnects")).toHaveText(/^\d+\.\d%$/);
    await expect(panel.locator(".ca_win_streak_value")).toHaveText(/^([+-]\d+|0)$/);
    await expect(panel.locator("canvas")).toHaveCount(3);
    await expect(panel.getByTestId("error-message")).toHaveCount(0);
  });

  test("shows insights for a real Lichess player", async ({ page, serviceWorker }) => {
    test.skip(!process.env.LICHESS_PAT, "Needs a Lichess personal access token in LICHESS_PAT");
    await setLichessAccessToken(serviceWorker, process.env.LICHESS_PAT);
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replaceAll("OpponentName", "DrNykterstein"),
    );
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await expect(panel.locator(".ca_elo_range_current_value")).toHaveText(/^\d{3,4}$/, { timeout: 30_000 });
    await expect(panel.locator(".ca_disconnects")).toHaveText(/^\d+\.\d%$/);
    await expect(panel.locator("canvas")).toHaveCount(3); // stats, move times, and openings (in a hidden tab)
    await expect(panel.getByTestId("error-message")).toHaveCount(0);
  });
});
