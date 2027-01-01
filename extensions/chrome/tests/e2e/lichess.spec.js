import {
  answerLichessSignIn,
  expect,
  fact,
  getLichessAccessToken,
  LICHESS_GAME_URL,
  loadedPanel,
  readJson,
  restartBackgroundWorker,
  routeModifiedPage,
  setLichessAccessToken,
  stopBackgroundWorker,
  test,
} from "./fixtures.js";
import { openLichessGame } from "./games.js";
import {
  expectClockToStandOut,
  expectNothingMoved,
  expectToStandOut,
  lowestTextContrast,
  runningAnimations,
  SEES_FAINT_COLOURS,
  textPositions,
} from "./measure.js";

const NOT_LOOKED_UP = {
  "a page that isn't a game": (html) => html.replace('<main class="round">', '<main class="tour">'),
  "an opponent without a profile": (html) =>
    html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a> (1843)', "Anonymous"),
};
const PICTURED_WIDTHS = [222, 340];
const TELLS_THEMES_APART = { threshold: 0.04 };

const analytics = readJson("data", "lichess-analytics.json");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

const TABS = ["Results", "Openings", "Finishes", "Clock"];
const CHART_PARTS = {
  Results: [".ca_tile--win", ".ca_tile--draw", ".ca_tile--lose", ".ca_square", ".ca_streak"],
  Openings: [".ca_tile--win", ".ca_tile--draw", ".ca_tile--lose"],
  Finishes: [".ca_tile--win", ".ca_tile--lose", ".ca_track"],
  Clock: [".ca_tile--shade"],
};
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
      await openLichessGame(page, { width });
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

  test("only looks up an opponent with a profile, on the page of a game", async ({ page, api }) => {
    const panel = page.locator(".ca_lichess");
    for (const [kind, modify] of Object.entries(NOT_LOOKED_UP)) {
      await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", modify);
      await page.goto(LICHESS_GAME_URL, { waitUntil: "networkidle" });
      await expect(panel, kind).toHaveCount(0);
    }

    await openLichessGame(page);

    await expect(panel).toBeVisible();
    await expect
      .poll(() => api.requestsTo("/user-analytics").map(({ params }) => params.username))
      .toEqual(["OpponentName"]);
  });

  test("shows the results first", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("won as White")).toBeVisible();
    await expect(panel.locator(".ca_tile--win")).toHaveCount(32);
    await expect(panel.getByText("Below their best")).toBeVisible();
    await expect(fact(panel, "Rating")).toHaveText("1843");
    await expect(fact(panel, "Peak")).toHaveText("1987");
    await expect(fact(panel, "Puzzles")).toHaveText("2104");
    await expect(fact(panel, "Accuracy")).toHaveText("78%");
    await expect(fact(panel, "Disconnects")).toHaveText("0.4%");
    await expect(panel).toHaveScreenshot("results.png");
  });

  test("shows the openings", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Openings");

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByText("Accelerated London System")).toBeVisible();
    await expect(panel.getByText("13 other openings")).toBeVisible();
    await expect(panel.getByText("in 14 of 60 games")).toBeVisible();
    await expect(panel).toHaveScreenshot("openings.png");
  });

  test("shows how games end", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await openTab(page, "Finishes");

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
    await expect(panel).toHaveScreenshot("clock.png", SEES_FAINT_COLOURS);
  });

  test.describe("while loading", () => {
    let release;

    test.beforeEach(({ api }) => {
      release = api.hold();
    });

    async function openEarly(page, options) {
      await openLichessGame(page, options);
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
          if (PICTURED_WIDTHS.includes(width)) {
            await expect(panel).toHaveScreenshot(`loading-${name.toLowerCase()}-${width}.png`, SEES_FAINT_COLOURS);
          }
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

        await expect(panel).toHaveScreenshot(`loading-results-${theme}.png`, TELLS_THEMES_APART);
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
  });

  test("remembers the selected tab, even after Chrome has stopped the idle background worker", async ({ page }) => {
    await page.goto(LICHESS_GAME_URL);
    await expect(page.locator(".ca_lichess").getByText("Last 60 games")).toBeVisible();
    await stopBackgroundWorker(page);
    await openTab(page, "Finishes");
    await expect(page.getByRole("tab", { name: "Finishes", selected: true })).toBeVisible();

    await page.reload();

    await expect(page.getByRole("tab", { name: "Finishes", selected: true })).toBeVisible();
  });

  for (const colorScheme of ["dark", "light"]) {
    test(`draws its charts in ${colorScheme} colours of Windows' high-contrast mode`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active", colorScheme });
      await page.goto(LICHESS_GAME_URL);
      await expect(loadedPanel(page, "lichess")).toBeVisible();

      for (const [name, parts] of Object.entries(CHART_PARTS)) {
        await openTab(page, name);
        await expectToStandOut(page, parts);
      }
      await expectClockToStandOut(page);
    });
  }

  test.describe("themes", () => {
    for (const theme of ["light", "transp"]) {
      test(`follows the ${theme} theme`, async ({ page }) => {
        await openLichessGame(page, { theme });

        const panel = page.locator(".ca_lichess");
        await expect(panel.getByText("Last 60 games")).toBeVisible();
        await expect(panel).toHaveScreenshot(`results-${theme}.png`, SEES_FAINT_COLOURS);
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
        await openLichessGame(page, { width });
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

    for (const name of ["Openings", "Finishes", "Clock"]) {
      await openTab(page, name);
      expect((await panel.boundingBox()).width).toEqual(width);
    }
  });

  for (const tab of ["Openings", "Finishes", "Clock"]) {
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
    await page.goto(LICHESS_GAME_URL);

    const panel = page.locator(".ca_lichess");
    await expect(panel.getByRole("button", { name: "Reconnect with Lichess" })).toBeVisible();
    await expect.poll(() => getLichessAccessToken(serviceWorker)).toBeUndefined();
  });
});
