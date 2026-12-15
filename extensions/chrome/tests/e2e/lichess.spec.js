import {
  answerLichessSignIn,
  expect,
  fact,
  getLichessAccessToken,
  LICHESS_GAME_URL,
  lowestTextContrast,
  readJson,
  routeModifiedPage,
  setLichessAccessToken,
  setPreferences,
  test,
} from "./fixtures.js";

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';

const analytics = readJson("data", "lichess-analytics.json");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

const openTab = (page, name) => page.getByRole("tab", { name }).click();

test.describe("signing in", () => {
  test("asks the player to connect when there is no access token", async ({ page, api }) => {
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByRole("button", { name: "Connect with Lichess" })).toBeVisible();
    await expect(panel).toHaveScreenshot("sign-in.png");
    expect(api.requestsTo("/user-analytics")).toHaveLength(0);
  });

  for (const width of [222, 350]) {
    test(`shows insights after connecting, without changing size at ${width}px`, async ({
      page,
      api,
      serviceWorker,
    }) => {
      await answerLichessSignIn(serviceWorker, { approve: true });
      const release = api.hold();
      await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
        html.replace("width: 340px", `width: ${width}px`),
      );
      await page.goto(LICHESS_GAME_URL);
      await expect(page.locator(".ca_lichess").getByText("No account permissions needed")).toBeVisible();
      const panel = page.locator(".ca_lichess");
      const height = (await panel.boundingBox()).height;

      await panel.getByRole("button", { name: "Connect with Lichess" }).click();

      await expect(panel.getByText("Looking up their games")).toBeVisible();
      expect((await panel.boundingBox()).height).toEqual(height);
      release();
      await expect(panel.getByText("Last 60 games")).toBeVisible();
      expect((await panel.boundingBox()).height).toEqual(height);
      expect(api.requestsTo("/user-analytics")[0].headers.authorization).toEqual("Bearer new-access-token");
      await expect.poll(() => getLichessAccessToken(serviceWorker)).toEqual("new-access-token");
    });
  }

  test("offers to try again when the player doesn't approve", async ({ page, serviceWorker }) => {
    await answerLichessSignIn(serviceWorker, { approve: false });
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_lichess");
    await panel.getByRole("button", { name: "Connect with Lichess" }).click();

    await expect(panel.getByRole("alert")).toContainText("That didn’t connect");

    await answerLichessSignIn(serviceWorker, { approve: true });
    await panel.getByRole("button", { name: "Try again" }).click();
    await expect(panel.getByText("Last 60 games")).toBeVisible();
  });

  test("asks to reconnect when the access token has expired", async ({ page, api, serviceWorker }) => {
    await setLichessAccessToken(serviceWorker, "old-access-token", 1000);
    await page.goto(LICHESS_GAME_URL);

    await expect(page.locator(".ca_lichess").getByRole("heading", { name: "Time to reconnect" })).toBeVisible();
    expect(api.requests).toHaveLength(0);
  });
});

test.describe("when connected", () => {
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

  for (const width of [218, 340]) {
    test(`keeps the clock's labels apart in a wider font at ${width}px`, async ({ page }) => {
      await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
        html.replace("width: 340px", `width: ${width}px; letter-spacing: 0.5px`),
      );
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(LICHESS_GAME_URL);
      await openTab(page, "Clock");
      const panel = page.locator(".ca_lichess");
      const edges = (locator) =>
        locator.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const { left, right } = range.getBoundingClientRect();
          return { left, right };
        });

      const title = await edges(panel.getByText("Time per move"));
      const key = await edges(panel.locator(".ca_clock_key"));
      const longestLabel = await edges(panel.getByText("Long think"));
      const grid = await panel.locator(".ca_tile--shade").first().boundingBox();

      expect(title.right).toBeLessThan(key.left);
      expect(longestLabel.right).toBeLessThan(grid.x);
    });
  }

  for (const width of [218, 274, 307, 340]) {
    test(`keeps the longest phrases on one line in a wider font at ${width}px`, async ({ page, api }) => {
      const losingOnTime = { mateRate: 0, resignRate: 0, outOfTimeRate: 1 };
      api.userAnalytics.body = {
        ...analytics,
        games: { ...analytics.games, stats: { ...analytics.games.stats, lose: losingOnTime } },
        performance: { ...analytics.performance, currentWinningStreak: 0, currentLosingStreak: 12, tilt: true },
      };
      await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
        html.replace("width: 340px", `width: ${width}px; letter-spacing: 0.5px`),
      );
      await page.goto(LICHESS_GAME_URL);
      const panel = page.locator(".ca_lichess");
      const expectOneLine = async (locator) => {
        await expect(locator).toBeVisible();
        const { lines, hiddenWidth } = await locator.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return {
            lines: new Set(Array.from(range.getClientRects(), ({ bottom }) => Math.round(bottom))).size,
            hiddenWidth: element.scrollWidth - element.clientWidth,
          };
        });
        expect({ lines, hiddenWidth }).toEqual({ lines: 1, hiddenWidth: 0 });
      };

      await expectOneLine(panel.getByText("Tilt: lost last 12"));
      await expectOneLine(panel.getByText("won as White"));
      await expectOneLine(panel.getByText("Last 60 games"));
      const streak = await panel.getByText("Tilt: lost last 12").boundingBox();
      const box = await panel.boundingBox();
      expect(streak.x + streak.width).toBeLessThanOrEqual(box.x + box.width);
      const results = await panel.locator(".ca_score__results").boundingBox();
      expect(streak.y).toBeGreaterThanOrEqual(results.y + results.height);

      await openTab(page, "Openings");
      await expectOneLine(panel.getByText("Queens Pawn Game").last());
      await openTab(page, "Endings");
      await expectOneLine(panel.getByText("Can be beaten on time"));
    });
  }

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

  test("asks to reconnect when Lichess rejects the access token", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 401, body: { message: "Unauthorised" } };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByRole("button", { name: "Reconnect with Lichess" })).toBeVisible();
    await expect.poll(() => getLichessAccessToken(serviceWorker)).toBeUndefined();
  });

  test("renders below the game info when the chat is disabled", async ({ page, api }) => {
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replace('<section class="mchat">Chat room</section>', ""),
    );
    await page.goto(LICHESS_GAME_URL);

    await expect(page.locator(".round__side > :last-child .ca_lichess")).toBeVisible();
    await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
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
