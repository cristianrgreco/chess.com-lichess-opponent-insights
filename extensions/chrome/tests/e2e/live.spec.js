import {
  CHESSCOM_GAME_URL,
  expect,
  fact,
  LICHESS_GAME_URL,
  routeModifiedPage,
  setLichessAccessToken,
  test,
} from "./fixtures.js";

test.use({ mockApi: false, trace: "off" });

test.describe("@live", () => {
  test.describe.configure({ timeout: 60_000 });

  test("shows insights for a real Chess.com player", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace(">OpponentName</span>", ">Hikaru</span>"),
    );
    await page.goto(CHESSCOM_GAME_URL);

    const panel = page.locator(".ca_chesscom");
    await expect(fact(panel, "Rating")).toHaveText(/^\d{3,4}$/, { timeout: 30_000 });
    await expect(fact(panel, "Peak")).toHaveText(/^\d{3,4}$/);
    await expect(fact(panel, "Disconnects")).toHaveText(/^\d+\.\d%$/);
    await expect(panel.getByRole("img", { name: /^\d+ won, \d+ drawn, \d+ lost$/ })).toBeVisible();
    await expect(panel.locator(".ca_openings__opening").first()).toBeVisible();
    await expect(panel.getByText("Time per move")).toBeVisible();
    await expect(panel.getByRole("alert")).toHaveCount(0);
  });

  test("shows insights for a real Lichess player", async ({ page, serviceWorker }) => {
    test.skip(!process.env.LICHESS_PAT, "Needs a Lichess personal access token in LICHESS_PAT");
    await setLichessAccessToken(serviceWorker, process.env.LICHESS_PAT);
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replaceAll("OpponentName", "DrNykterstein"),
    );
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(fact(panel, "Rating")).toHaveText(/^\d{3,4}$/, { timeout: 30_000 });
    await expect(fact(panel, "Disconnects")).toHaveText(/^\d+\.\d%$/);
    for (const name of ["Openings", "Endings", "Clock"]) {
      await panel.getByRole("tab", { name }).click();
      await expect(panel.getByText("No recent games to show.")).toHaveCount(0);
    }
    await expect(panel.getByRole("alert")).toHaveCount(0);
  });
});
