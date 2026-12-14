import {
  expect,
  getLichessAccessToken,
  LICHESS_GAME_URL,
  readJson,
  routeModifiedPage,
  setLichessAccessToken,
  test,
} from "./fixtures.js";

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';

const analytics = readJson("data", "lichess-analytics.json");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

test("asks the user to authorise with Lichess when there is no access token", async ({ page, api }) => {
  await page.goto(LICHESS_GAME_URL);

  const panel = page.locator(".ca_container_root");
  await expect(panel.getByRole("button", { name: "Authorise with Lichess" })).toBeVisible();
  await expect(panel).toHaveScreenshot("unauthorised.png");
  expect(api.requestsTo("/user-analytics")).toHaveLength(0);
});

test.describe("when authorised", () => {
  test.beforeEach(async ({ serviceWorker }) => {
    await setLichessAccessToken(serviceWorker, "test-access-token");
  });

  test("requests analytics for the opponent", async ({ page, api }) => {
    await page.goto(LICHESS_GAME_URL);

    await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
    const [request] = api.requestsTo("/user-analytics");
    expect(request.params).toEqual({
      platform: "lichess",
      username: "OpponentName",
      gameType: "blitz",
      colour: "white",
    });
    expect(request.headers.authorization).toEqual("Bearer test-access-token");
  });

  test("requests analytics when Lichess is in another language", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html
        .replace("Play OpponentName", "Spielen OpponentName")
        .replace(GAME_SETUP, '10+5 • Gewertet • <span title="Schnellschach">Schnellschach</span>'),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
    expect(api.requestsTo("/user-analytics")[0].params).toMatchObject({ username: "OpponentName", gameType: "rapid" });
  });

  test("requests analytics for UltraBullet games", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace(GAME_SETUP, '¼+0 • Rated • <span title="Insanely fast games">UltraBullet</span>'),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
    expect(api.requestsTo("/user-analytics")[0].params.gameType).toEqual("ultraBullet");
  });

  test("does nothing for unsupported game types", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace(GAME_SETUP, '3+2 • Rated • <a class="variant-link" href="/variant/chess960">CHESS960</a>'),
    );
    await page.goto(LICHESS_GAME_URL);
    await page.waitForTimeout(1500);

    await expect(page.locator(".ca_container_root")).toHaveCount(0);
    expect(api.requests).toHaveLength(0);
  });

  test("shows the stats tab", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await expect(panel.locator(".ca_elo_range_current_value")).toHaveText("1843");
    await expect(panel.locator(".ca_puzzle_rating")).toHaveText("2104");
    await expect(panel.locator(".ca_disconnects")).toHaveText("0.4%");
    await expect(panel.locator(".ca_win_streak_value")).toHaveText("+3");
    await expect(panel).toHaveScreenshot("stats.png");
  });

  test("shows the openings tab", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await panel.getByText("Openings", { exact: true }).click();
    await expect(panel).toHaveScreenshot("openings.png");
  });

  test("remembers the selected tab", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_container_root");
    await panel.getByText("Openings", { exact: true }).click();
    await expect(panel.locator(".ca_tab.ca_active")).toHaveText("Openings");

    await page.reload();

    await expect(page.locator(".ca_container_root .ca_tab.ca_active")).toHaveText("Openings");
  });

  test("loads and saves opponent notes", async ({ page, api }) => {
    api.opponentNotes = { OpponentName: "Plays the London every game." };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await panel.locator(".ca_tab_icon").click();
    const notes = panel.getByPlaceholder("Opponent notes...");
    await expect(notes).toHaveValue("Plays the London every game.");
    await expect(panel).toHaveScreenshot("notes.png");

    await notes.fill("Plays the London every game. Flags in time trouble.");
    await panel.getByRole("button", { name: "Save" }).click();

    await expect.poll(() => api.requestsTo("/opponent-notes", "POST")).toHaveLength(1);
    expect(JSON.parse(api.requestsTo("/opponent-notes", "POST")[0].body)).toEqual({
      username: "MyUser",
      opponentName: "OpponentName",
      notes: "Plays the London every game. Flags in time trouble.",
    });
    expect(api.requestsTo("/opponent-notes")[0].params).toEqual({ username: "MyUser", opponentName: "OpponentName" });
  });

  test("shows an error when analytics cannot be fetched", async ({ page, api }) => {
    api.userAnalytics = { status: 500, body: {} };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await expect(panel.getByTestId("error-message")).toHaveText("Failed to fetch user analytics.");
  });

  test("asks the user to authorise again when the access token is rejected", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 401, body: { message: "Unauthorised" } };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await expect(panel.getByRole("button", { name: "Authorise with Lichess" })).toBeVisible();
    await expect(panel.getByTestId("error-message")).toHaveCount(0);
    await expect.poll(() => getLichessAccessToken(serviceWorker)).toBeUndefined();
  });

  test("leaves the wins bar empty when the opponent has no wins", async ({ page, api }) => {
    api.userAnalytics = {
      status: 200,
      body: {
        ...analytics,
        games: {
          ...analytics.games,
          stats: { ...analytics.games.stats, win: { mateRate: null, resignRate: null, outOfTimeRate: null } },
        },
      },
    };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_container_root");
    await expect(panel.locator(".ca_elo_range_current_value")).toHaveText("1843");
    await expect(panel).toHaveScreenshot("stats-no-wins.png");
  });

  test("renders below the game info when the chat is disabled", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace('<section class="mchat">Chat room</section>', ""),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect(page.locator(".round__side > :last-child .ca_container_root")).toBeVisible();
    await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
  });
});

test("does nothing when the opponent is anonymous", async ({ page, api }) => {
  await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
    html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a> (1843)', "Anonymous"),
  );
  await page.goto(LICHESS_GAME_URL);
  await page.waitForTimeout(1500);

  await expect(page.locator(".ca_container_root")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("does nothing on pages that are not games", async ({ page, api }) => {
  await page.route(LICHESS_GAME_URL, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<html><head><title>lichess.org</title></head><body></body></html>",
    }),
  );
  await page.goto(LICHESS_GAME_URL);
  await page.waitForTimeout(1500);

  await expect(page.locator(".ca_container_root")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});
