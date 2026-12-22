import {
  answerLichessSignIn,
  expect,
  expectNothingMoved,
  fact,
  getLichessAccessToken,
  LICHESS_GAME_URL,
  loadedPanel,
  lowestTextContrast,
  readJson,
  readPage,
  restartBackgroundWorker,
  routeModifiedPage,
  runningAnimations,
  setLichessAccessToken,
  setPreferences,
  stopBackgroundWorker,
  test,
  textPositions,
} from "./fixtures.js";

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';

const analytics = readJson("data", "lichess-analytics.json");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

const TABS = ["Results", "Openings", "Endings", "Clock"];
const openTab = (page, name) => page.getByRole("tab", { name }).click();

const seeThroughTilesWhileOpening = (page, name) =>
  page.getByRole("tab", { name }).evaluate(async (tab) => {
    const readTiles = () =>
      Array.from(document.querySelectorAll(".ca_tile--shade, .ca_tile--draw"), (tile) => {
        const { opacity, backgroundColor } = getComputedStyle(tile);
        return { opacity, backgroundColor };
      });

    tab.click();
    await new Promise(requestAnimationFrame);
    const animations = document.getAnimations();
    const moves = animations.filter(({ transitionProperty }) => transitionProperty === "transform");
    const endOfMoves = Math.max(...moves.map(({ effect }) => effect.getComputedTiming().endTime));
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = endOfMoves;
    }
    const whenTilesStop = readTiles();
    animations.forEach((animation) => animation.finish());
    return { whenTilesStop, atRest: readTiles() };
  });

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

  test("connects after Chrome has stopped the idle background worker", async ({ page, serviceWorker }) => {
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_lichess");
    await expect(panel.getByRole("button", { name: "Connect with Lichess" })).toBeVisible();
    await restartBackgroundWorker(page, serviceWorker);
    await answerLichessSignIn(serviceWorker, { approve: true });

    await panel.getByRole("button", { name: "Connect with Lichess" }).click();

    await expect(panel.getByText("Last 60 games")).toBeVisible();
  });

  test("offers to try again when Chrome stops the background worker during the sign-in", async ({
    page,
    serviceWorker,
  }) => {
    await serviceWorker.evaluate(() => void (chrome.identity.launchWebAuthFlow = () => new Promise(() => {})));
    await page.goto(LICHESS_GAME_URL);
    const panel = page.locator(".ca_lichess");
    await panel.getByRole("button", { name: "Connect with Lichess" }).click();
    await expect(panel.getByRole("button", { name: "Waiting…" })).toBeDisabled();

    await stopBackgroundWorker(page);

    await expect(panel.getByRole("alert")).toContainText("That didn’t connect");
    await expect(panel.getByRole("button", { name: "Try again" })).toBeEnabled();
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
    await expect(panel.getByText("Resigns most lost games")).toBeVisible();
    await expect(panel).toHaveScreenshot("endings.png");
  });

  test("shows the time per move", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Clock");

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("5.4s", { exact: true })).toBeVisible();
    await expect(panel.getByText("Slowest from 4:00 to 3:30")).toBeVisible();
    await expect(panel).toHaveScreenshot("clock.png");
  });

  test.describe("while loading", () => {
    let release;

    test.beforeEach(({ api }) => {
      release = api.hold();
    });

    async function openEarly(page, { width = 340, theme = "dark" } = {}) {
      await page.route(LICHESS_GAME_URL, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: readPage("lichess-game.html")
            .replace("width: 340px", `width: ${width}px`)
            .replace('class="dark"', `class="${theme}"`),
        }),
      );
      await page.goto(LICHESS_GAME_URL);
      const panel = page.locator(".ca_lichess");
      await expect(panel.getByRole("status")).toHaveText("Looking up their games");
      return panel;
    }

    for (const width of [222, 307, 340, 350]) {
      test(`outlines every tab at ${width}px, and nothing moves when the games arrive`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const panel = await openEarly(page, { width });
        const size = await panel.boundingBox();
        const outlines = {};

        for (const name of TABS) {
          await openTab(page, name);
          await expect(panel).toHaveScreenshot(`loading-${name.toLowerCase()}-${width}.png`);
          expect(await panel.boundingBox()).toEqual(size);
          expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toEqual(0);
          outlines[name] = await textPositions(panel);
        }

        release();
        await expect(loadedPanel(page, "lichess")).toBeVisible();

        for (const name of TABS) {
          await openTab(page, name);
          expect(await panel.boundingBox()).toEqual(size);
          expectNothingMoved(outlines[name], await textPositions(panel));
        }
      });
    }

    for (const theme of ["light", "transp"]) {
      test(`follows the ${theme} theme`, async ({ page }) => {
        const panel = await openEarly(page, { theme });

        for (const name of TABS) {
          await openTab(page, name);
          await expect(panel).toHaveScreenshot(`loading-${name.toLowerCase()}-${theme}.png`);
        }
      });
    }

    test("stays readable in every opaque theme", async ({ page }) => {
      await openEarly(page);

      for (const theme of ["dark", "light"]) {
        await page.evaluate((className) => (document.documentElement.className = className), theme);
        for (const name of TABS) {
          await openTab(page, name);
          expect(await lowestTextContrast(page, ".ca_lichess")).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    test("opens the remembered tab", async ({ page, serviceWorker }) => {
      await setPreferences(serviceWorker, { currentTab: "ENDINGS" });
      const panel = await openEarly(page);

      await expect(page.getByRole("tab", { name: "Endings", selected: true })).toBeVisible();
      await expect(panel.getByText("Resignation")).toBeVisible();
    });

    for (const name of TABS) {
      test(`reveals the games once on the ${name.toLowerCase()} tab`, async ({ page }) => {
        await openEarly(page);
        await openTab(page, name);
        expect(await runningAnimations(page, "ca_reveal")).toEqual(0);
        await page.evaluate(() => {
          window.reveals = new Set();
          document.addEventListener("animationstart", ({ animationName }) => {
            if (animationName.startsWith("ca_reveal")) window.reveals.add(animationName);
          });
        });

        release();

        await expect(loadedPanel(page, "lichess")).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.reveals.size)).toEqual(1);
        await expect.poll(() => runningAnimations(page, "ca_reveal")).toEqual(0);
        expect(await runningAnimations(page, "ca_s")).toEqual(0);
        for (const other of [...TABS, name]) {
          await openTab(page, other);
          expect(await runningAnimations(page, "ca_reveal")).toEqual(0);
        }
      });
    }

    test("doesn't animate for players who prefer reduced motion", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openEarly(page);

      for (const name of TABS) {
        await openTab(page, name);
        expect(await page.evaluate(() => document.getAnimations().length)).toEqual(0);
      }
    });

    test("stops looking busy when the games can't be loaded", async ({ page, api }) => {
      const panel = await openEarly(page);
      api.userAnalytics = { status: 500, body: {} };
      release();

      await expect(panel.getByRole("alert")).toBeVisible();
      await expect(panel.getByRole("status")).toHaveCount(0);
      expect(await runningAnimations(page, "ca_s")).toEqual(0);
    });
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

  test("remembers the selected tab, even after Chrome has stopped the idle background worker", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();
    await stopBackgroundWorker(page);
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
        for (const name of TABS) {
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

        for (const name of TABS) {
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

  test("shows everything else when the ratings are hidden", async ({ page, api }) => {
    api.userAnalytics.body = {
      ...analytics,
      performance: {
        ...analytics.performance,
        lowestRating: null,
        lowestRatingDateTime: null,
        highestRating: null,
        highestRatingDateTime: null,
        currentRating: null,
        totalNumberOfGames: 0,
        totalNumberOfDisconnects: 0,
      },
      latestPuzzleRating: null,
    };
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Last 60 games")).toBeVisible();
    for (const label of ["Rating", "Peak", "Puzzles", "Disconnects"]) {
      await expect(fact(panel, label)).toHaveText("–");
    }
    await expect(panel).toHaveScreenshot("no-ratings.png");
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

  for (const tab of ["Openings", "Endings", "Clock"]) {
    test(`settles on the final colours of the ${tab} tab by the time the tiles stop moving`, async ({ page }) => {
      await page.goto(LICHESS_GAME_URL);
      await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();

      const { whenTilesStop, atRest } = await seeThroughTilesWhileOpening(page, tab);

      expect(atRest).not.toHaveLength(0);
      expect(whenTilesStop).toEqual(atRest);
    });
  }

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
    const release = api.hold();
    await page.goto(LICHESS_GAME_URL);
    await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
    await stopBackgroundWorker(page);
    release();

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
