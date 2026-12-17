import {
  expect,
  fact,
  LICHESS_GAME_URL,
  lowestTextContrast,
  readJson,
  routeModifiedPage,
  setPreferences,
  test,
} from "./fixtures.js";

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';

const analytics = readJson("data", "lichess-analytics.json");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

const openTab = (page, name) => page.getByRole("tab", { name }).click();

for (const width of [222, 350]) {
  test(`keeps its size from looking up the games to showing them at ${width}px`, async ({ page, api }) => {
    const release = api.hold();
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace("width: 340px", `width: ${width}px`),
    );
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Looking up their games")).toBeVisible();
    const height = (await panel.boundingBox()).height;

    release();

    await expect(panel.getByText("Last 60 games")).toBeVisible();
    expect((await panel.boundingBox()).height).toEqual(height);
  });
}

test.describe("on a game page", () => {
  test("looks up the opponent's games on Lichess, without a token", async ({ page, api }) => {
    await page.goto(LICHESS_GAME_URL);

    await expect.poll(() => api.lookups()).toHaveLength(1);
    const [{ headers, ...lookup }] = api.lookups();
    expect(lookup).toEqual({ platform: "lichess", username: "OpponentName", gameType: "blitz", colour: "white" });
    expect(headers.authorization).toBeUndefined();
    await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();
  });

  test("requests analytics when Lichess is in another language", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html
        .replace("Play OpponentName", "Spielen OpponentName")
        .replace(GAME_SETUP, '10+5 • Gewertet • <span title="Schnellschach">Schnellschach</span>'),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect.poll(() => api.lookups()).toHaveLength(1);
    expect(api.lookups()[0]).toMatchObject({ username: "OpponentName", gameType: "rapid" });
  });

  test("requests analytics for UltraBullet games", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace(GAME_SETUP, '¼+0 • Rated • <span title="Insanely fast games">UltraBullet</span>'),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect.poll(() => api.lookups()).toHaveLength(1);
    expect(api.lookups()[0].gameType).toEqual("ultraBullet");
  });

  test("does nothing for unsupported game types", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace(GAME_SETUP, '3+2 • Rated • <a class="variant-link" href="/variant/chess960">CHESS960</a>'),
    );
    await page.goto(LICHESS_GAME_URL);
    await page.waitForTimeout(1500);

    await expect(page.locator(".ca_lichess")).toHaveCount(0);
    expect(api.requests).toHaveLength(0);
  });

  test("shows the results first", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("won as White")).toBeVisible();
    await expect(panel.locator(".ca_tile--win")).toHaveCount(32);
    await expect(panel.getByText("Well below their best")).toBeVisible();
    await expect(fact(panel, "Rating")).toHaveText("1843");
    await expect(fact(panel, "Peak")).toHaveText("1987");
    await expect(fact(panel, "Puzzles")).toHaveText("2104");
    await expect(fact(panel, "Disconnects")).toHaveText("0.4%");
    await expect(panel).toHaveScreenshot("results.png");
  });

  test("shows the openings", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Openings");

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("84% accuracy")).toBeVisible();
    await expect(panel.getByText("13 other openings")).toBeVisible();
    await expect(panel.getByText("in 14 of 60 games")).toBeVisible();
    await expect(panel).toHaveScreenshot("openings.png");
  });

  test("shows how games end", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Endings");

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Can be beaten on time")).toBeVisible();
    await expect(panel).toHaveScreenshot("endings.png");
  });

  test("shows the time per move", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Clock");

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Long think")).toBeVisible();
    await expect(panel.getByText("Slowest from 4:00 to 3:30")).toBeVisible();
    await expect(panel).toHaveScreenshot("clock.png");
  });

  test("shows that it is loading", async ({ page, api }) => {
    const release = api.hold();
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Looking up their games")).toBeVisible();
    await expect(panel).toHaveScreenshot("loading.png");

    release();
    await expect(panel.getByText("Last 60 games")).toBeVisible();
  });

  test("moves between tabs with the keyboard", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await page.getByRole("tab", { name: "Results" }).focus();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Openings", selected: true })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("tab", { name: "Clock", selected: true })).toBeFocused();
  });

  test("remembers the selected tab", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Endings");
    await expect(page.getByRole("tab", { name: "Endings", selected: true })).toBeVisible();

    await page.reload();

    await expect(page.getByRole("tab", { name: "Endings", selected: true })).toBeVisible();
  });

  test("shows the results to players who last used a tab that no longer exists", async ({ page, serviceWorker }) => {
    await setPreferences(serviceWorker, { currentTab: "NOTES" });
    await page.goto(LICHESS_GAME_URL);

    await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Results", selected: true })).toBeVisible();
  });

  test.describe("themes", () => {
    for (const theme of ["light", "transp"]) {
      test(`follows the ${theme} theme`, async ({ page }) => {
        await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
          html.replace('class="dark"', `class="${theme}"`),
        );
        await page.goto(LICHESS_GAME_URL);

        const panel = page.locator(".ca_lichess");
        await expect(panel.getByText("Last 60 games")).toBeVisible();
        await expect(panel).toHaveScreenshot(`results-${theme}.png`);
      });
    }

    test("stays readable in every opaque theme", async ({ page }) => {
      await page.goto(LICHESS_GAME_URL);
      await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();

      for (const theme of ["dark", "light"]) {
        await page.evaluate((className) => (document.documentElement.className = className), theme);
        for (const name of ["Results", "Openings", "Endings", "Clock"]) {
          await openTab(page, name);
          expect(await lowestTextContrast(page, ".ca_lichess")).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  });

  test.describe("column widths", () => {
    for (const width of [222, 307, 350]) {
      test(`fits every tab into ${width}px`, async ({ page }) => {
        await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
          html.replace("width: 340px", `width: ${width}px`),
        );
        await page.goto(LICHESS_GAME_URL);
        const panel = page.locator(".ca_lichess");
        await expect(panel.getByText("Last 60 games")).toBeVisible();
        const { height } = await panel.boundingBox();

        for (const name of ["Results", "Openings", "Endings", "Clock"]) {
          await openTab(page, name);
          await expect(panel).toHaveScreenshot(`${name.toLowerCase()}-${width}.png`);
          expect((await panel.boundingBox()).height).toEqual(height);
          expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toEqual(0);
        }
      });
    }
  });

  test("doesn't widen a column that is sized by its content", async ({ page }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace("width: 340px", "width: max-content; min-width: 218px"),
    );
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Last 60 games")).toBeVisible();

    const { width } = await panel.boundingBox();

    for (const name of ["Openings", "Endings", "Clock"]) {
      await openTab(page, name);
      expect((await panel.boundingBox()).width).toEqual(width);
    }
  });

  test("says so when there are no games", async ({ page, api }) => {
    const noRates = { mateRate: null, resignRate: null, outOfTimeRate: null };
    api.userAnalytics.body = {
      ...analytics,
      games: { stats: { numberOfGames: 0, win: noRates, lose: noRates }, results: [], openings: [], moveTimes: [] },
    };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("No recent games")).toBeVisible();
    await openTab(page, "Clock");
    await expect(panel.getByText("No recent games to show.")).toBeVisible();
  });

  test("doesn't animate for players who prefer reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(LICHESS_GAME_URL);
    await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();

    await openTab(page, "Openings");

    expect(await page.evaluate(() => document.getAnimations().length)).toEqual(0);
  });

  test("can try again when the insights can't be loaded", async ({ page, api }) => {
    api.userAnalytics = { status: 500, body: {} };
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_lichess");
    await expect(panel.getByRole("alert")).toContainText("Couldn’t load this opponent’s games.");
    await expect(panel).toHaveScreenshot("error.png");

    api.userAnalytics = { status: 200, body: analytics };
    await panel.getByRole("button", { name: "Try again" }).click();

    await expect(panel.getByText("Last 60 games")).toBeVisible();
  });

  test("renders below the game info when the chat is disabled", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace('<section class="mchat">Chat room</section>', ""),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect(page.locator(".round__side > :last-child .ca_lichess")).toBeVisible();
    await expect.poll(() => api.lookups()).toHaveLength(1);
  });
});

test("does nothing when the opponent is anonymous", async ({ page, api }) => {
  await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
    html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a> (1843)', "Anonymous"),
  );
  await page.goto(LICHESS_GAME_URL);
  await page.waitForTimeout(1500);

  await expect(page.locator(".ca_lichess")).toHaveCount(0);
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

  await expect(page.locator(".ca_lichess")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});
