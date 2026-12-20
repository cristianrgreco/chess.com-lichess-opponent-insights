import {
  CHESSCOM_GAME_URL,
  expect,
  expectNothingMoved,
  fact,
  loadedPanel,
  lowestTextContrast,
  pauseAnimations,
  readJson,
  routeModifiedPage,
  runningAnimations,
  test,
  textPositions,
} from "./fixtures.js";
import { findMisplacedText } from "./text-fit.js";

const OPPONENT_NAME = ".player-top [data-test-element='user-tagline-username']";
const OPPONENT_WITH_FLAG =
  /OpponentName<\/span>\s*<div class="cc-country-flag-component" data-user-block-part="flag"><\/div>/;

function withOpponentWithoutFlag(name) {
  return (html) => html.replace(OPPONENT_WITH_FLAG, `${name}</span>`);
}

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
  await expect(panel.getByText("Strong: Accelerated London System")).toBeVisible();
  await expect(fact(panel, "Rating")).toHaveText("1128");
  await expect(fact(panel, "Peak")).toHaveText("1346");
  await expect(fact(panel, "Puzzles")).toHaveText("1739");
  await expect(fact(panel, "Disconnects")).toHaveText("1.7%");
  await expect(page).toHaveScreenshot("panel.png");
});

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

    await expect(panelWithInsights(page)).toHaveScreenshot("panel-picture.png");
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
  test("opens when the insights arrive", async ({ page, api }) => {
    const release = api.hold();
    await page.goto(CHESSCOM_GAME_URL);
    const panel = page.locator(".ca_chesscom");
    await expect(panel).toHaveAttribute("data-open", "false");
    await expect(panel.locator(".ca_chesscom__content")).not.toBeInViewport();

    release();

    await expect(panel).toHaveAttribute("data-open", "true");
    await expect(panel.getByText("Strong: Accelerated London System")).toBeInViewport();
  });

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
    await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "AnotherOpponent"));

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

  async function openEarly(page, themeClass = "dark-mode") {
    await page.goto(CHESSCOM_GAME_URL);
    await page.evaluate((className) => (document.documentElement.className = className), themeClass);
    await page.getByRole("button", { name: "Show insights about OpponentName" }).click();
    const panel = page.locator(".ca_chesscom");
    await expect.poll(() => leftEdge(panel)).toEqual(PANEL_LEFT_WHEN_OPEN);
    await expect(panel.getByRole("status")).toHaveText("Looking up their gamesa few seconds");
    return panel;
  }

  for (const theme of ["dark", "light"]) {
    test(`outlines the insights in the ${theme} theme`, async ({ page }) => {
      const panel = await openEarly(page, `${theme}-mode`);

      await expect(panel).toHaveScreenshot(`panel-loading-${theme}.png`);
      expect(await lowestTextContrast(page, ".ca_chesscom__content")).toBeGreaterThanOrEqual(4.5);
    });
  }

  test("outlines the insights over the player's background picture", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace("<body>", `<body style="--theme-background-image: linear-gradient(#33415f, #8a5f78, #142734)">`),
    );

    await expect(await openEarly(page)).toHaveScreenshot("panel-loading-picture.png");
  });

  test("goes back to the outline when the next game starts", async ({ page, api }) => {
    const panel = await openEarly(page);
    release();
    await expect(panelWithInsights(page)).toBeVisible();

    api.hold();
    await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "AnotherOpponent"));

    await expect(panel.getByRole("status")).toBeVisible();
    await expect(panelWithInsights(page)).toHaveCount(0);
  });

  test("only animates what can be seen", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    await expect(page.locator(".ca_chesscom")).toHaveAttribute("data-open", "false");
    expect(await runningAnimations(page, "ca_sweep")).toEqual(0);
    expect(await runningAnimations(page, "ca_spin")).toEqual(0);

    await page.getByRole("button", { name: "Show insights about OpponentName" }).click();
    expect(await runningAnimations(page, "ca_sweep")).toBeGreaterThan(0);
    expect(await runningAnimations(page, "ca_spin")).toEqual(1);
  });

  test("doesn't animate for players who prefer reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openEarly(page);

    expect(await page.evaluate(() => document.getAnimations().length)).toEqual(0);
  });

  test.describe("for an opponent with two insights, two openings and three kinds of ending", () => {
    test.beforeEach(({ api }) => {
      const { games, performance } = analytics;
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
        performance: { ...performance, currentLosingStreak: 1 },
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
      { height: 720, distances: [0, 40, 82, 101] },
      { height: 1000, distances: [0, 50, 154, 178] },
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

    test("doesn't slide anything when the panel opens by itself", async ({ page }) => {
      await page.goto(CHESSCOM_GAME_URL);
      await expect(page.locator(".ca_chesscom")).toHaveAttribute("data-open", "false");
      await pauseAnimations(page);

      release();
      await expect(panelWithInsights(page)).toHaveAttribute("data-open", "true");

      expect(await runningAnimations(page, "ca_grow")).toBeGreaterThan(0);
      expect(await runningAnimations(page, "ca_settle")).toEqual(0);
    });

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
      await expect(panel).toHaveScreenshot("panel-loading-720.png");
      const insights = panel.locator(".ca_chesscom__insights");
      const outline = await textPositions(insights);
      expect(Object.keys(outline)).toHaveLength(14);

      release();
      await expect(panelWithInsights(page)).toBeVisible();

      expectNothingMoved(outline, await textPositions(insights));
    });
  });
});

test.describe("partial data", () => {
  const noRatings = { lowestRating: null, highestRating: null, highestRatingDateTime: null, currentRating: null };
  const noStreak = { currentLosingStreak: null, currentWinningStreak: null, tilt: false };
  const withoutParts = ({ performance, latestPuzzleRating = analytics.latestPuzzleRating, moveTimes }) => ({
    games: { ...analytics.games, moveTimes: moveTimes ?? analytics.games.moveTimes },
    performance: { ...analytics.performance, ...performance },
    latestPuzzleRating,
  });

  test.use({ viewport: { width: 1280, height: 720 } });

  test("shows everything else when the ratings are missing", async ({ page, api }) => {
    api.userAnalytics.body = withoutParts({ performance: noRatings, latestPuzzleRating: null });
    await page.goto(CHESSCOM_GAME_URL);

    const panel = panelWithInsights(page);
    for (const rating of ["Rating", "Peak", "Puzzles"]) {
      await expect(fact(panel, rating)).toHaveText("–");
    }
    await expect(fact(panel, "Disconnects")).toHaveText("1.7%");
    await expect(panel.getByRole("img", { name: "32 won, 4 drawn, 24 lost" })).toBeVisible();
    await expect(panel.getByText("Strong: Accelerated London System")).toBeVisible();
    await expect(panel.getByText("How games end")).toBeVisible();
    await expect(panel.getByText("Time per move")).toBeVisible();
    await expect(panel).toHaveScreenshot("panel-no-ratings.png");
  });

  for (const [missing, parts] of Object.entries({
    ratings: { performance: noRatings, latestPuzzleRating: null },
    streak: { performance: noStreak },
    "ratings and streak": { performance: { ...noRatings, ...noStreak }, latestPuzzleRating: null },
    "ratings, streak and move times": {
      performance: { ...noRatings, ...noStreak },
      latestPuzzleRating: null,
      moveTimes: [],
    },
  })) {
    test(`fits without the ${missing}`, async ({ page, api }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      api.userAnalytics.body = withoutParts(parts);
      await page.goto(CHESSCOM_GAME_URL);

      const panel = panelWithInsights(page);
      await expect(panel).toBeVisible();
      expect(await findMisplacedText(panel)).toEqual([]);
      const content = panel.locator(".ca_chesscom__content");
      expect(await content.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
      expect(await content.innerText()).not.toMatch(/null|undefined|NaN/);
    });
  }
});

test.describe("unusual opponents", () => {
  test("says so when there are no games", async ({ page, api }) => {
    const noRates = { mateRate: null, resignRate: null, outOfTimeRate: null };
    api.userAnalytics.body = {
      games: { stats: { numberOfGames: 0, win: noRates, lose: noRates }, results: [], openings: [], moveTimes: [] },
      performance: {
        lowestRating: null,
        highestRating: null,
        currentRating: null,
        totalNumberOfGames: 0,
        totalNumberOfDisconnects: 0,
        currentLosingStreak: 0,
        currentWinningStreak: 0,
        tilt: false,
      },
      latestPuzzleRating: null,
    };
    await page.goto(CHESSCOM_GAME_URL);

    const panel = page.locator(".ca_chesscom");
    await expect(panel.getByText("No recent blitz games as White")).toBeVisible();
    await expect(fact(panel, "Rating")).toHaveText("–");
    await expect(panel).toHaveScreenshot("panel-no-games.png");
  });

  test("points out an opponent on tilt", async ({ page, api }) => {
    api.userAnalytics.body = {
      ...analytics,
      performance: { ...analytics.performance, currentLosingStreak: 5, tilt: true },
    };
    await page.goto(CHESSCOM_GAME_URL);

    await expect(page.locator(".ca_chesscom").getByText("Tilt: lost last 5")).toBeVisible();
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
});

test("reloads analytics when a new game starts against another opponent", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);

  await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "AnotherOpponent"));

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(2);
  expect(api.requestsTo("/user-analytics")[1].params.username).toEqual("AnotherOpponent");
  await expect(page.locator(".ca_chesscom h1")).toHaveText("AnotherOpponent");
});

test("reloads analytics when the player elements are re-rendered for a new game", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);

  await page.locator(".player-top").evaluate((player) => {
    const newPlayer = player.cloneNode(true);
    newPlayer.querySelector("[data-test-element='user-tagline-username']").textContent = "AnotherOpponent";
    newPlayer.querySelector(".clock-top").classList.replace("clock-white", "clock-black");
    player.replaceWith(newPlayer);
  });

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(2);
  expect(api.requestsTo("/user-analytics")[1].params).toMatchObject({ username: "AnotherOpponent", colour: "black" });
});

test("waits while Chess.com is looking for an opponent, in any language", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", withOpponentWithoutFlag("Противник"));
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(1500);
  expect(api.requests).toHaveLength(0);

  await page.locator(".player-top .cc-user-block-component").evaluate((userBlock) => {
    userBlock.querySelector("[data-test-element='user-tagline-username']").textContent = "OpponentName";
    userBlock.insertAdjacentHTML(
      "beforeend",
      '<div class="cc-country-flag-component" data-user-block-part="flag"></div>',
    );
  });

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
  expect(api.requestsTo("/user-analytics")[0].params.username).toEqual("OpponentName");
});

test("does nothing against a guest", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", withOpponentWithoutFlag("Guest1498091042"));
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(2500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("does nothing against an opponent whose name can't be a username", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
    html.replace(">OpponentName</span>", ">Gotham Chess</span>"),
  );
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(2500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("does nothing in a game against a bot", async ({ page, api }) => {
  await page.goto("https://www.chess.com/game/computer/123456789");
  await page.waitForTimeout(2500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("stops showing the last opponent when the next game is against a bot", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect(page.locator(".ca_chesscom h1")).toHaveText("OpponentName");

  await page.evaluate(() => window.history.pushState(null, "", "/game/computer/123456789"));
  await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "Grook"));

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requestsTo("/user-analytics")).toHaveLength(1);
});

test("stops showing the last opponent when the next one is a guest", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect(page.locator(".ca_chesscom h1")).toHaveText("OpponentName");

  await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "Guest1498091042"));

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requestsTo("/user-analytics")).toHaveLength(1);
});

test("does nothing for daily games", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
    html.replace("game-time-blitz", "game-time-daily"),
  );
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(2500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("keeps the bars of lopsided openings and endings inside their columns", async ({ page, api }) => {
  const onlyMates = { mateRate: 1, resignRate: 0, outOfTimeRate: 0 };
  const opening = {
    name: "Italian Game",
    insights: { numberOfGames: 64, totals: { win: 60, draw: 0, lose: 4 }, results: {} },
    variations: [],
  };
  api.userAnalytics.body = {
    ...analytics,
    games: {
      ...analytics.games,
      stats: { numberOfGames: 64, win: onlyMates, lose: onlyMates },
      results: [...Array(60).fill("win"), ...Array(4).fill("lose")],
      openings: [opening],
    },
  };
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

test("does nothing on pages that are not games", async ({ page, api }) => {
  await page.goto("https://www.chess.com/home");
  await page.waitForTimeout(1500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});
