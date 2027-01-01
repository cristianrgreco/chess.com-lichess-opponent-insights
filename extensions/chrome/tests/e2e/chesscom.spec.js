import { createAnalytics, createOpening } from "../analytics.js";
import { setBoard } from "./chesscom-board.js";
import {
  CHESSCOM_GAME_URL,
  expect,
  fact,
  loadedPanel,
  readJson,
  routeModifiedPage,
  test,
  turnOffExtension,
  updateExtension,
} from "./fixtures.js";
import {
  expectClockToStandOut,
  expectNothingMoved,
  expectToStandOut,
  lowestTextContrast,
  pauseAnimations,
  runningAnimations,
  SEES_FAINT_COLOURS,
  textPositions,
} from "./measure.js";

const analytics = readJson("data", "chesscom-analytics.json");

const PANEL_LEFT_WHEN_OPEN = 880;
const leftEdge = (panel) => panel.evaluate((element) => element.getBoundingClientRect().left);
const panelWithInsights = (page) => loadedPanel(page, "chesscom");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

test("requests analytics for the opponent", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
  const [request] = api.requestsTo("/user-analytics");
  expect(request.params).toEqual({
    platform: "chesscom",
    username: "OpponentName",
    gameType: "blitz",
    colour: "white",
  });
  expect(request.headers.authorization).toBeUndefined();
});

test("starts when a game begins without the page reloading", async ({ page, api }) => {
  await page.goto("https://www.chess.com/play/online");
  await page.waitForTimeout(500);
  expect(api.requests).toHaveLength(0);

  await page.evaluate((url) => history.pushState({}, "", url), CHESSCOM_GAME_URL);

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
});

test("shows insights about the opponent", async ({ page }) => {
  await page.goto(CHESSCOM_GAME_URL);

  const panel = page.locator(".ca_chesscom");
  await expect(panel.getByText("Last 60 blitz games as White")).toBeVisible();
  await expect(panel.getByRole("img", { name: "32 won, 4 drawn, 24 lost" })).toBeVisible();
  await expect(panel.getByText("Strong: London System")).toBeVisible();
  await expect(fact(panel, "Rating")).toHaveText("1128");
  await expect(fact(panel, "Peak")).toHaveText("1346");
  await expect(fact(panel, "Puzzles")).toHaveText("1739");
  await expect(fact(panel, "Disconnects")).toHaveText("1.7%");
  await expect(page).toHaveScreenshot("panel.png");
});

const CHART_PARTS = [
  ".ca_board i",
  ".ca_board b",
  ".ca_square",
  ".ca_streak",
  ".ca_bar",
  ".ca_bar i",
  ".ca_chesscom__handle-file i",
];

for (const colorScheme of ["dark", "light"]) {
  test(`draws its charts in ${colorScheme} colours of Windows' high-contrast mode`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active", colorScheme });
    await page.goto(CHESSCOM_GAME_URL);
    await expect(panelWithInsights(page)).toBeVisible();

    await expectToStandOut(page, CHART_PARTS);
    await expectClockToStandOut(page);
  });
}

test.describe("themes", () => {
  test("follows Chess.com's light theme", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace('class="dark-mode"', 'class="light-mode"'),
    );
    await page.goto(CHESSCOM_GAME_URL);

    await expect(panelWithInsights(page)).toHaveScreenshot("panel-light.png");
  });

  test("shows the player's background picture behind the insights", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace("<body>", `<body style="--theme-background-image: linear-gradient(#33415f, #8a5f78, #142734)">`),
    );
    await page.goto(CHESSCOM_GAME_URL);

    await expect(panelWithInsights(page)).toHaveScreenshot("panel-picture.png", SEES_FAINT_COLOURS);
  });

  test("stays readable in every theme", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const panel = panelWithInsights(page);
    await expect(panel).toBeVisible();

    for (const theme of ["dark-mode", "light-mode"]) {
      await page.evaluate((className) => (document.documentElement.className = className), theme);
      expect(await lowestTextContrast(page, ".ca_chesscom__content")).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test.describe("window sizes", () => {
  test("fits every window from 720px tall without scrolling", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const content = panelWithInsights(page).locator(".ca_chesscom__content");
    await expect(content).toBeVisible();

    for (const height of [720, 859, 860, 899, 900, 911, 930, 960, 1000]) {
      await page.setViewportSize({ width: 1280, height });
      const hidden = () => content.evaluate((element) => element.scrollHeight - element.clientHeight);
      await expect.poll(hidden, `at ${height}px`).toBeLessThanOrEqual(0);
    }
  });

  test.describe("720px tall", () => {
    test.use({ viewport: { width: 1280, height: 720 } });

    test("fits everything without scrolling", async ({ page }) => {
      await page.goto(CHESSCOM_GAME_URL);

      const panel = panelWithInsights(page);
      await expect(panel.getByText("Time per move")).toBeInViewport();
      const content = panel.locator(".ca_chesscom__content");
      expect(await content.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
      await expect(panel).toHaveScreenshot("panel-720.png");
    });
  });

  test.describe("500px tall", () => {
    test.use({ viewport: { width: 1280, height: 500 } });

    test("scrolls to what doesn't fit", async ({ page }) => {
      await page.goto(CHESSCOM_GAME_URL);

      const clock = panelWithInsights(page).getByText("Time per move");
      await expect(clock).not.toBeInViewport();
      await clock.scrollIntoViewIfNeeded();
      await expect(clock).toBeInViewport();
    });
  });
});

test.describe("opening and closing", () => {
  test("can be closed and opened with the keyboard", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const panel = panelWithInsights(page);
    await expect(panel).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Hide insights about OpponentName" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel).toHaveAttribute("data-open", "false");

    await page.keyboard.press("Enter");
    await expect(panel).toHaveAttribute("data-open", "true");
  });

  test("sums up the results on the handle while closed", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    await page.getByRole("button", { name: "Hide insights about OpponentName" }).click();

    const handle = page.getByRole("button", { name: "Show insights about OpponentName" });
    await expect(handle.locator(".ca_square--win")).toHaveCount(4);
    await expect(handle).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".ca_chesscom__content")).not.toBeInViewport();
  });

  test("stays open without moving when the next game starts", async ({ page, api }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const panel = page.locator(".ca_chesscom");
    await expect.poll(() => leftEdge(panel)).toEqual(PANEL_LEFT_WHEN_OPEN);

    api.hold();
    await meet(page, "AnotherOpponent");

    await expect(panel.getByText("Looking up their games")).toBeVisible();
    expect(await leftEdge(panel)).toEqual(PANEL_LEFT_WHEN_OPEN);
  });

  test("stays closed on the next page once closed, until it's opened again", async ({ page }) => {
    const handle = page.locator(".ca_chesscom__handle");
    const panel = page.locator(".ca_chesscom");
    await page.goto(CHESSCOM_GAME_URL);
    await page.getByRole("button", { name: "Hide insights about OpponentName" }).click();
    await expect(panel).toHaveAttribute("data-open", "false");

    await page.reload();
    await expect(handle.locator(".ca_square--win")).toHaveCount(4);
    await expect(panel).toHaveAttribute("data-open", "false");
    await handle.click();
    await expect(panel).toHaveAttribute("data-open", "true");

    await page.reload();
    await expect(handle.locator(".ca_square--win")).toHaveCount(4);
    await expect(panel).toHaveAttribute("data-open", "true");
  });

  test("doesn't animate for players who prefer reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(CHESSCOM_GAME_URL);
    await expect(panelWithInsights(page)).toBeVisible();

    await page.getByRole("button", { name: "Hide insights about OpponentName" }).click();

    expect(await page.evaluate(() => document.getAnimations().length)).toEqual(0);
  });
});

test.describe("while loading", () => {
  let release;

  test.beforeEach(({ api }) => {
    release = api.hold();
  });

  async function openEarly(page) {
    await page.goto(CHESSCOM_GAME_URL);
    await page.getByRole("button", { name: "Show insights about OpponentName" }).click();
    const panel = page.locator(".ca_chesscom");
    await expect.poll(() => leftEdge(panel)).toEqual(PANEL_LEFT_WHEN_OPEN);
    await expect(panel.getByRole("status")).toHaveText("Looking up their games");
    return panel;
  }

  test("outlines the insights, readable in every theme", async ({ page }) => {
    const panel = await openEarly(page);

    await expect(panel).toHaveScreenshot("panel-loading-dark.png", SEES_FAINT_COLOURS);
    for (const theme of ["dark-mode", "light-mode"]) {
      await page.evaluate((className) => (document.documentElement.className = className), theme);
      expect(await lowestTextContrast(page, ".ca_chesscom__content")).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("outlines the insights over the player's background picture", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace("<body>", `<body style="--theme-background-image: linear-gradient(#33415f, #8a5f78, #142734)">`),
    );

    await expect(await openEarly(page)).toHaveScreenshot("panel-loading-picture.png", SEES_FAINT_COLOURS);
  });

  test("only animates what can be seen", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    await expect(page.locator(".ca_chesscom")).toHaveAttribute("data-open", "false");
    expect(await runningAnimations(page, "ca_shine")).toEqual(0);
    expect(await runningAnimations(page, "ca_spin")).toEqual(0);

    await page.getByRole("button", { name: "Show insights about OpponentName" }).click();
    expect(await runningAnimations(page, "ca_shine")).toBeGreaterThan(0);
    expect(await runningAnimations(page, "ca_spin")).toEqual(1);
  });

  test("doesn't animate for players who prefer reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openEarly(page);

    expect(await page.evaluate(() => document.getAnimations().length)).toEqual(0);
  });

  test.describe("for an opponent with three insights, two openings and three kinds of ending", () => {
    test.beforeEach(({ api }) => {
      const { games } = analytics;
      const withoutOtherEndings = (rates) => ({ ...rates, resignRate: 1 - rates.mateRate - rates.outOfTimeRate });
      api.userAnalytics.body = {
        ...analytics,
        games: {
          ...games,
          stats: {
            ...games.stats,
            win: withoutOtherEndings(games.stats.win),
            lose: withoutOtherEndings(games.stats.lose),
          },
          openings: games.openings.slice(0, 2),
        },
      };
    });

    const headingPositions = async (page) => {
      const positions = await textPositions(page.locator(".ca_chesscom__insights"));
      return Object.fromEntries(
        ["What stands out", "Openings", "How games end", "Time per move"].map((heading) => [
          heading,
          positions[heading],
        ]),
      );
    };

    for (const { height, distances } of [
      { height: 720, distances: [0, 20, 39, 58] },
      { height: 1000, distances: [0, 25, 103, 127] },
    ]) {
      test(`slides the sections up from where the outline was in a window ${height}px tall`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height });
        await openEarly(page);
        const outline = await headingPositions(page);
        const play = await pauseAnimations(page);

        release();
        await expect(panelWithInsights(page)).toBeVisible();

        expectNothingMoved(outline, await headingPositions(page));

        await play();
        await expect.poll(() => runningAnimations(page, "ca_")).toEqual(0);
        const settled = await headingPositions(page);
        const movedUp = Object.keys(outline).map((heading) => outline[heading][1] - settled[heading][1]);
        expect(movedUp).toEqual(distances);
      });
    }

    test("slides once, not each time the panel is opened", async ({ page }) => {
      await openEarly(page);
      release();
      await expect(panelWithInsights(page)).toBeVisible();
      await expect.poll(() => runningAnimations(page, "ca_")).toEqual(0);

      await page.getByRole("button", { name: "Hide insights about OpponentName" }).click();
      await page.getByRole("button", { name: "Show insights about OpponentName" }).click();

      expect(await runningAnimations(page, "ca_settle")).toEqual(0);
    });

    test("doesn't slide for players who prefer reduced motion", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openEarly(page);
      release();
      await expect(panelWithInsights(page)).toBeVisible();

      expect(await page.evaluate(() => document.getAnimations().length)).toEqual(0);
    });
  });

  test.describe("720px tall", () => {
    test.use({ viewport: { width: 1280, height: 720 } });

    test("fits without scrolling, and nothing moves when the insights arrive", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const panel = await openEarly(page);
      const content = panel.locator(".ca_chesscom__content");
      expect(await content.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
      await expect(panel).toHaveScreenshot("panel-loading-720.png", SEES_FAINT_COLOURS);
      const insights = panel.locator(".ca_chesscom__insights");
      const outline = await textPositions(insights);
      expect(Object.keys(outline)).toHaveLength(17);

      release();
      await expect(panelWithInsights(page)).toBeVisible();

      expectNothingMoved(outline, await textPositions(insights));
    });
  });
});

test("fits the longest username", async ({ page }) => {
  const username = "W".repeat(25);
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
    html.replaceAll("OpponentName", username),
  );
  await page.goto(CHESSCOM_GAME_URL);

  await expect.poll(() => leftEdge(page.locator(".ca_chesscom"))).toEqual(PANEL_LEFT_WHEN_OPEN);
  const heading = page.locator(".ca_chesscom").getByRole("heading", { name: username });
  await expect(heading).toHaveAttribute("title", username);
  const { x, width } = await heading.boundingBox();
  expect(x + width).toBeLessThanOrEqual(1260);
});

const meet = (page, opponent) => page.evaluate(setBoard, { white: opponent });

test("follows one opponent after another, and only looks up players", async ({ page, api }) => {
  const panel = page.locator(".ca_chesscom");
  await page.goto(CHESSCOM_GAME_URL);
  await expect(panel.locator("h1")).toHaveText("OpponentName");

  await meet(page, "Guest1498091042");
  await expect(panel).toHaveCount(0);
  await meet(page, "AnotherOpponent");

  await expect(panel.locator("h1")).toHaveText("AnotherOpponent");
  await expect
    .poll(() => api.requestsTo("/user-analytics").map(({ params }) => params.username))
    .toEqual(["OpponentName", "AnotherOpponent"]);
});

test("still opens and follows the opponents after the extension is updated", async ({ page, context }) => {
  const panel = panelWithInsights(page);
  await page.goto(CHESSCOM_GAME_URL);
  await expect(panel).toHaveAttribute("data-open", "true");

  await updateExtension(context);

  await panel.locator(".ca_chesscom__handle").click();
  await expect(panel).toHaveAttribute("data-open", "false");
  await meet(page, "AnotherOpponent");
  await expect(panel.locator("h1")).toHaveText("AnotherOpponent");
});

test("goes away and looks nobody up once the extension is turned off", async ({ page, context, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect(panelWithInsights(page)).toBeVisible();

  await turnOffExtension(context);
  await meet(page, "AnotherOpponent");

  await expect(page.locator(".ca_panel")).toHaveCount(0);
  expect(api.requestsTo("/user-analytics").map(({ params }) => params.username)).toEqual(["OpponentName"]);
});

test("keeps the bars of lopsided openings and endings inside their columns", async ({ page, api }) => {
  const onlyMates = { mateRate: 1, resignRate: 0, outOfTimeRate: 0 };
  api.userAnalytics.body = createAnalytics({
    openings: [createOpening("Italian Game", { win: 60, lose: 4 })],
    win: onlyMates,
    lose: onlyMates,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(CHESSCOM_GAME_URL);
  const panel = page.locator(".ca_chesscom");
  await expect(panel.getByText("Last 64 blitz games as White")).toBeVisible();

  const bars = panel.locator(".ca_bar");
  await expect(bars).toHaveCount(7);
  const overflowing = await bars.evaluateAll(
    (tracks) =>
      tracks.filter((track) => {
        const { left, right } = track.getBoundingClientRect();
        return Array.from(track.children).some((bar) => {
          const box = bar.getBoundingClientRect();
          return box.width < 3 || box.left < left - 0.5 || box.right > right + 0.5;
        });
      }).length,
  );
  expect(overflowing).toEqual(0);
});

test("marks the handle when the insights can't be loaded, and can try again", async ({ page, api }) => {
  api.userAnalytics = { status: 500, body: {} };
  await page.goto(CHESSCOM_GAME_URL);

  const panel = page.locator(".ca_chesscom");
  const handle = page.getByRole("button", {
    name: "Show insights about OpponentName, which failed to load",
  });
  await expect(handle.getByText("!")).toBeInViewport();
  await expect(panel).toHaveAttribute("data-open", "false");

  await handle.click();
  await expect(panel.getByRole("alert")).toContainText("Couldn’t load this opponent’s games.");
  await expect(panel).toHaveScreenshot("panel-error.png");

  api.userAnalytics = { status: 200, body: analytics };
  await panel.getByRole("button", { name: "Try again" }).click();

  await expect(panel.getByText("Last 60 blitz games as White")).toBeVisible();
  expect(api.requestsTo("/user-analytics")).toHaveLength(2);
});
