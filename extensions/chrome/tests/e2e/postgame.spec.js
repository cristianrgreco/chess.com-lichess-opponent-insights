import { finishedGame } from "../finished-games.js";
import {
  answerAnalysisWith,
  CHESSCOM_GAME_URL,
  expect,
  finishChesscomGame,
  finishLichessGame,
  LICHESS_EXPORT_URL,
  loadedPanel,
  lowestTextContrast,
  openFinishedLichessGame,
  openLichessGame,
  readJson,
  readRatingRequest,
  reopenLichessGame,
  routeModifiedPage,
  setLichessAccessToken,
  setPreferences,
  setRatingRequest,
  test,
} from "./fixtures.js";

const LICHESS_WAIT_MS = 2500;
const ENGINE_TIMEOUT_MS = 90_000;
const TOP_OF_CHESSCOMS_AD = 249;
const TIME_TO_NOTICE_MS = 5000;
const ACCESSIBLE_CONTRAST = 4.5;

const analytics = {
  lichess: readJson("data", "lichess-analytics.json"),
  chesscom: readJson("data", "chesscom-analytics.json"),
};
const postgameTab = (page) => page.getByRole("tab", { name: "Review" });
const chesscomTab = (page) => page.locator(".ca_chesscom__postgame-tab");
const card = (page) => page.locator(".ca_postgame");
const heightOf = async (locator) => (await locator.boundingBox()).height;
const bottomOf = async (locator) => {
  const { y, height } = await locator.boundingBox();
  return y + height;
};

test.describe("on Lichess", () => {
  test.beforeEach(async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setLichessAccessToken(serviceWorker);
    await answerAnalysisWith(serviceWorker, null);
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  test("shows nothing during the game, then opens a last tab, even after other tabs were used", async ({ page }) => {
    const game = finishedGame("missedMate");
    await openLichessGame(page, game);
    const panel = loadedPanel(page, "lichess");
    await expect(panel.getByRole("tab")).toHaveText(["Results", "Openings", "Endings", "Clock"]);
    await panel.getByRole("tab", { name: "Openings" }).click();
    await panel.getByRole("tab", { name: "Results" }).click();
    const height = await heightOf(panel);
    const chat = await page.locator(".mchat").boundingBox();

    await finishLichessGame(page, game);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("tab")).toHaveText(["Results", "Openings", "Endings", "Clock", "Review"]);
    await expect(card(page).getByRole("heading")).toHaveText("You missed checkmate");
    const link = card(page).getByRole("link", { name: "Find the mate" });
    await expect(link).toHaveAttribute(
      "href",
      /^https:\/\/chessgameinsights\.com\/lichess\/abcd1234#side=.*&from=card&move=\d+$/,
    );
    await expect(link).toHaveAttribute("target", "_blank");
    expect(await heightOf(panel)).toEqual(height);
    expect(await page.locator(".mchat").boundingBox()).toEqual(chat);
    expect(await lowestTextContrast(page, ".ca_postgame")).toBeGreaterThanOrEqual(ACCESSIBLE_CONTRAST);
    await expect(panel).toHaveScreenshot("lichess.png");
  });

  test("fits the narrowest column, with a flag instead of the word", async ({ page, serviceWorker }) => {
    const game = finishedGame("theyMissedPiece");
    await answerAnalysisWith(serviceWorker, game.engineCard);
    await openLichessGame(page, game, (html) => html.replace("width: 340px", "width: 222px"));
    const panel = loadedPanel(page, "lichess");
    const height = await heightOf(panel);

    await finishLichessGame(page, game);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(postgameTab(page)).toHaveText("");
    await expect(card(page).getByRole("link")).toBeVisible();
    expect(await heightOf(panel)).toEqual(height);
    await expect(panel).toHaveScreenshot("lichess-narrow.png");
  });

  test("leaves the other tabs as they were, and remembers only those", async ({ page, serviceWorker }) => {
    await setPreferences(serviceWorker, { currentTab: "ENDINGS" });
    const readPreferences = () =>
      serviceWorker.evaluate(async () => JSON.parse((await chrome.storage.sync.get("preferences")).preferences));
    const game = finishedGame("comeback");
    await openLichessGame(page, game);
    const panel = loadedPanel(page, "lichess");
    await expect(panel.getByRole("tab", { name: "Endings" })).toHaveAttribute("aria-selected", "true");

    await finishLichessGame(page, game);
    await expect(card(page)).toBeVisible();
    expect(await readPreferences()).toEqual({ currentTab: "ENDINGS" });

    await panel.getByRole("tab", { name: "Openings" }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(panel.locator(".ca_row_label").first()).toBeVisible();
    await postgameTab(page).click();

    await expect(card(page)).toBeVisible();
    await expect.poll(readPreferences).toEqual({ currentTab: "OPENINGS" });
  });

  test("shows that it's reading the game straight away", async ({ page, serviceWorker }) => {
    await serviceWorker.evaluate(() => {
      chrome.runtime.sendMessage = ({ payload }) => {
        chrome.tabs.sendMessage(payload.tabId, { action: "POSTGAME_PROGRESS", read: 23, total: 76 });
        return new Promise((resolve) => (self.answerAnalysis = resolve));
      };
    });
    const game = finishedGame("missedMate");
    await openLichessGame(page, game);
    const panel = loadedPanel(page, "lichess");
    const height = await heightOf(panel);

    await finishLichessGame(page, game);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".ca_postgame[role='status']")).toContainText("Reading your game");
    await expect(page.locator(".ca_postgame[role='status']")).toContainText("Move 12 of 38");
    expect(await heightOf(panel)).toEqual(height);
    await expect(panel).toHaveScreenshot("lichess-reading.png");
    await expect.poll(() => serviceWorker.evaluate(() => typeof self.answerAnalysis)).toEqual("function");
    await serviceWorker.evaluate(() => self.answerAnalysis(null));
    await expect(card(page).getByRole("heading")).toHaveText("You missed checkmate");
  });

  test("asks Lichess for the game only after it ends, and only as often as it must", async ({ page }) => {
    const requests = [];
    page.on("request", (request) => LICHESS_EXPORT_URL.test(request.url()) && requests.push(request));
    const game = finishedGame("whatWon");
    await openLichessGame(page, game);
    await expect(loadedPanel(page, "lichess")).toBeVisible();
    expect(requests).toHaveLength(0);

    await finishLichessGame(page, game);
    await expect(card(page).getByRole("link")).toBeVisible();

    expect(requests).toHaveLength(1);
    expect(await requests[0].headerValue("accept")).toEqual("application/json");
  });

  test("links to the website when Lichess is busy, and keeps the tab", async ({ page }) => {
    const game = finishedGame("whatWon");
    await openLichessGame(page, game);
    await expect(loadedPanel(page, "lichess")).toBeVisible();
    await finishLichessGame(page, game);
    let requests = 0;
    await page.route(LICHESS_EXPORT_URL, (route) => {
      requests++;
      return route.fulfill({ status: 429 });
    });

    await page.waitForTimeout(LICHESS_WAIT_MS);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(card(page).getByRole("heading")).toHaveText("What decided it?");
    await expect(card(page).getByRole("link", { name: "See your game" })).toHaveAttribute(
      "href",
      `https://chessgameinsights.com/lichess/abcd1234#side=${game.side}`,
    );
    expect(requests).toEqual(1);
    await expect(loadedPanel(page, "lichess")).toHaveScreenshot("lichess-link.png");
  });

  test("gives every tab the same room around its name, up to the panel's edges", async ({ page }) => {
    const game = finishedGame("missedMate");
    await openLichessGame(page, game);
    const panel = loadedPanel(page, "lichess");
    await finishLichessGame(page, game);
    await expect(postgameTab(page)).toBeVisible();

    const { width, tabs } = await panel.evaluate((element) => {
      const boxOf = (tab) => {
        const range = document.createRange();
        range.selectNodeContents(tab);
        const [box, text] = [tab.getBoundingClientRect(), range.getBoundingClientRect()];
        return { width: box.width, left: text.left - box.left, right: box.right - text.right };
      };
      return {
        width: element.clientWidth,
        tabs: Array.from(element.querySelectorAll("[role=tab]"), boxOf),
      };
    });

    expect(Math.round(tabs.reduce((total, tab) => total + tab.width, 0))).toEqual(width);
    for (const { left, right } of tabs) {
      expect(left).toBeGreaterThan(4);
      expect(Math.abs(left - right)).toBeLessThan(1);
    }
  });

  test("brings the whole panel back when a finished game is opened again", async ({ page }) => {
    await reopenLichessGame(page, finishedGame("missedMate"));

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(card(page).getByRole("heading")).toHaveText("You missed checkmate");
    await postgameTab(page).press("ArrowRight");
    await expect(loadedPanel(page, "lichess")).toContainText("Last 60 games");
  });

  test("shows the card on the analysis page of a finished game", async ({ page }) => {
    const game = finishedGame("missedMate");
    await openFinishedLichessGame(page, game);

    await expect(card(page).getByRole("heading")).toHaveText("You missed checkmate");
    await expect(page.locator(".game__meta + div .ca_lichess--finished")).toHaveScreenshot("lichess-finished.png");
  });
});

test.describe("the player's own board", () => {
  const BOARD_PICTURE = "https://assets.example/board.svg";
  const [LIGHT, DARK] = ["#d9e0e6", "#315991"];
  const drawBoard = () => {
    const squares = Array.from({ length: 32 }, (_, i) => {
      const y = Math.floor(i / 4);
      return `<rect x="${(i % 4) * 2 + ((y + 1) % 2)}" y="${y}" width="1" height="1" fill="${DARK}"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 8 8"><rect width="8" height="8" fill="${LIGHT}"/>${squares.join("")}</svg>`;
  };
  const showPicture = (page) =>
    page.route(BOARD_PICTURE, (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: drawBoard(),
        headers: { "access-control-allow-origin": "*" },
      }),
    );
  const coloursOf = (page) =>
    card(page)
      .locator(".ca_position rect")
      .evaluateAll(([first, second]) => [first, second].map((rect) => rect.getAttribute("fill")));

  test.beforeEach(async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setLichessAccessToken(serviceWorker);
    await answerAnalysisWith(serviceWorker, null);
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  const onLichess = (html) =>
    html.replace(
      "</main>",
      `<cg-board></cg-board><style>cg-board::before { content: ""; background-image: url(${BOARD_PICTURE}) }</style></main>`,
    );

  test("gives the card and the website its colours on Lichess", async ({ page }) => {
    await showPicture(page);
    const game = finishedGame("missedMate");
    await openLichessGame(page, game, onLichess);
    await finishLichessGame(page, game);

    await expect(card(page).getByRole("link")).toHaveAttribute("href", /&board=d9e0e6-315991$/);
    expect(await coloursOf(page)).toEqual([LIGHT, DARK]);
  });

  test("gives the card and the website its colours on Chess.com", async ({ page }) => {
    await showPicture(page);
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace(
        '<div class="board"></div>',
        `<div class="board"></div><wc-chess-board style="background-image: url(${BOARD_PICTURE})"></wc-chess-board>`,
      ),
    );
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    await finishChesscomGame(page, finishedGame("missedMate"));

    await expect(card(page).getByRole("link")).toHaveAttribute("href", /&board=d9e0e6-315991$/);
    expect(await coloursOf(page)).toEqual([LIGHT, DARK]);
  });

  test("isn't needed: without its picture, the card has the site's usual colours", async ({ page }) => {
    await page.route(BOARD_PICTURE, (route) => route.abort());
    const game = finishedGame("missedMate");
    await openLichessGame(page, game, onLichess);
    await finishLichessGame(page, game);

    await expect(card(page).getByRole("link")).toHaveAttribute("href", /&move=\d+$/);
    expect(await coloursOf(page)).toEqual(["#f0d9b5", "#b58863"]);
  });
});

test.describe("on Chess.com", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.chesscom };
    await answerAnalysisWith(serviceWorker, null);
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  test("puts the card above the insights when the panel is open", async ({ page, serviceWorker }) => {
    const { engineCard } = finishedGame("theyMissedPiece");
    await answerAnalysisWith(serviceWorker, engineCard);
    await page.goto(CHESSCOM_GAME_URL);
    const panel = loadedPanel(page, "chesscom");
    await expect(panel).toHaveAttribute("data-open", "true");
    await expect(card(page)).toHaveCount(0);

    await finishChesscomGame(page, finishedGame("theyMissedPiece"));

    await expect(card(page).getByRole("heading")).toHaveText(/^They missed your/);
    const link = card(page).getByRole("link", { name: "See what else happened" });
    await expect(link).toHaveAttribute("href", engineCard.address);
    expect(await bottomOf(link)).toBeLessThan(TOP_OF_CHESSCOMS_AD);
    expect(await lowestTextContrast(page, ".ca_postgame")).toBeGreaterThanOrEqual(ACCESSIBLE_CONTRAST);
    await expect(chesscomTab(page)).toHaveCount(0);
    await expect(panel).toHaveScreenshot("chesscom-open.png");

    const clock = panel.locator(".ca_clock").last();
    await clock.scrollIntoViewIfNeeded();
    expect(await bottomOf(clock)).toBeLessThanOrEqual(720);
  });

  test("scrolls up to the card, when the panel was scrolled down", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 480 });
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    const content = page.locator(".ca_chesscom__content");
    await content.evaluate((element) => (element.scrollTop = element.scrollHeight));
    expect(await content.evaluate(({ scrollTop }) => scrollTop)).toBeGreaterThan(0);

    await finishChesscomGame(page, finishedGame("whereTurned"));

    await expect(card(page).getByRole("link")).toBeInViewport();
    expect(await content.evaluate(({ scrollTop }) => scrollTop)).toEqual(0);
  });

  test("leaves a closed panel closed, with a tab that opens it", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const panel = loadedPanel(page, "chesscom");
    await panel.locator(".ca_chesscom__handle").click();
    await expect(panel).toHaveAttribute("data-open", "false");

    await finishChesscomGame(page, finishedGame("heldUntil"));

    await expect(chesscomTab(page)).toHaveText("What decided it?");
    await expect(card(page).getByRole("link")).toHaveAttribute(
      "href",
      /^https:\/\/chessgameinsights\.com\/chesscom\/123456789#side=/,
    );
    await expect(panel).toHaveAttribute("data-open", "false");
    await expect(page).toHaveScreenshot("chesscom-closed.png");
    await chesscomTab(page).click();
    await expect(panel).toHaveAttribute("data-open", "true");
    await expect(card(page)).toBeInViewport();

    await panel.locator(".ca_chesscom__handle").click();
    await expect(chesscomTab(page)).toBeVisible();
  });

  test("works in light mode", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace('class="dark-mode"', 'class="light-mode"'),
    );
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();

    await finishChesscomGame(page, finishedGame("missedMate"));

    await expect(card(page).getByRole("link")).toBeVisible();
    expect(await lowestTextContrast(page, ".ca_postgame")).toBeGreaterThanOrEqual(ACCESSIBLE_CONTRAST);
    await expect(card(page)).toHaveScreenshot("chesscom-light.png");
  });

  test("takes the card away when the next game starts", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    await finishChesscomGame(page, finishedGame("whereTurned"));
    await expect(card(page)).toBeVisible();

    await page.evaluate(() => {
      history.pushState(null, "", "/game/live/123456790");
      document.querySelector(".result-row").remove();
    });

    await expect(card(page)).toHaveCount(0);
  });

  test("shows the card again after a reload, once it knows the player's name", async ({ page }) => {
    const game = finishedGame("whereTurned");
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    await finishChesscomGame(page, game);
    await expect(card(page)).toBeVisible();

    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace('<div class="resign-button-component"></div>', ""),
    );
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    await finishChesscomGame(page, game);

    await expect(card(page).getByRole("link")).toBeVisible();
  });

  test("shows no card for somebody else's game", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace('<div class="resign-button-component"></div>', ""),
    );
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    const message = page.waitForEvent("console", (entry) => entry.text().startsWith("No postgame card"));

    await finishChesscomGame(page, finishedGame("whereTurned"));

    await message;
    await expect(card(page)).toHaveCount(0);
  });
});

test.describe("asking for a rating", () => {
  const WIN = finishedGame("theyMissedPiece");
  const LOSS = finishedGame("whereTurned");
  const STORE_PAGES = [
    ["Rate us", "reviews"],
    ["Report a problem", "support"],
  ];
  const ratingLine = (page) => page.locator(".ca_rating");

  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page, serviceWorker }) => {
    await setLichessAccessToken(serviceWorker);
    await setRatingRequest(serviceWorker, { games: 5 });
    await answerAnalysisWith(serviceWorker, WIN.engineCard);
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  const SITES = {
    lichess: {
      play: async (page, game) => {
        await openLichessGame(page, game);
        await expect(loadedPanel(page, "lichess")).toBeVisible();
        await finishLichessGame(page, game);
        await expect(card(page).getByRole("link").first()).toBeVisible();
      },
    },
    chesscom: {
      play: async (page, game) => {
        await page.goto(CHESSCOM_GAME_URL);
        await expect(loadedPanel(page, "chesscom")).toBeVisible();
        await finishChesscomGame(page, game);
        await expect(card(page).getByRole("link").first()).toBeVisible();
      },
    },
  };

  for (const [site, { play }] of Object.entries(SITES)) {
    test.describe(`on ${site}`, () => {
      test.beforeEach(({ api }) => {
        api.userAnalytics = { status: 200, body: analytics[site] };
      });

      test("waits for a win, and keeps both links until the next game", async ({ page, serviceWorker }) => {
        await play(page, LOSS);
        await expect(ratingLine(page)).toHaveCount(0);

        await play(page, WIN);
        await page.evaluate(() => document.addEventListener("click", (event) => event.preventDefault()));
        for (const [name, storePage] of STORE_PAGES) {
          const link = ratingLine(page).getByRole("link", { name });
          await expect(link).toHaveAttribute("href", new RegExp(`/ldopalelffalhfdpfnljnepkglbocdgg/${storePage}$`));
          await link.click();
          await expect(link).toBeVisible();
        }

        await expect.poll(() => readRatingRequest(serviceWorker)).toEqual({ hasAsked: true });
        await play(page, WIN);
        await expect(ratingLine(page)).toHaveCount(0);
      });

      test("goes away for good when it's closed", async ({ page, serviceWorker }) => {
        await play(page, WIN);

        await ratingLine(page).getByRole("button", { name: "Don’t ask again" }).click();

        await expect(ratingLine(page)).toHaveCount(0);
        await expect(card(page)).toBeVisible();
        await expect.poll(() => readRatingRequest(serviceWorker)).toEqual({ hasAsked: true });
        await play(page, WIN);
        await expect(ratingLine(page)).toHaveCount(0);
      });

      test("only counts as asked once there was time to notice it", async ({ page, serviceWorker }) => {
        await play(page, WIN);
        await expect(ratingLine(page)).toBeInViewport();
        expect(await readRatingRequest(serviceWorker)).toEqual({ games: 5 });

        await expect
          .poll(() => readRatingRequest(serviceWorker), { timeout: 2 * TIME_TO_NOTICE_MS })
          .toEqual({ hasAsked: true });
        await expect(ratingLine(page)).toBeVisible();
      });

      test("fits under the card", async ({ page }) => {
        await play(page, WIN);

        await expect(ratingLine(page)).toBeVisible();
        expect(await lowestTextContrast(page, ".ca_postgame")).toBeGreaterThanOrEqual(ACCESSIBLE_CONTRAST);
        await expect(loadedPanel(page, site)).toHaveScreenshot(`${site}-rating.png`);
      });
    });
  }

  test("stays closed on Lichess after looking at another tab", async ({ page, api }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await SITES.lichess.play(page, WIN);
    await ratingLine(page).getByRole("button").click();

    await page.getByRole("tab", { name: "Results" }).click();
    await postgameTab(page).click();

    await expect(card(page)).toBeVisible();
    await expect(ratingLine(page)).toHaveCount(0);
  });

  test("doesn't count as asked while the panel on Chess.com is closed", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.chesscom };
    await page.goto(CHESSCOM_GAME_URL);
    const panel = loadedPanel(page, "chesscom");
    await panel.locator(".ca_chesscom__handle").click();
    await expect(panel).toHaveAttribute("data-open", "false");
    await finishChesscomGame(page, WIN);
    await expect(chesscomTab(page)).toBeVisible();
    await expect(ratingLine(page)).toBeAttached();

    await page.waitForTimeout(TIME_TO_NOTICE_MS + 1000);
    expect(await readRatingRequest(serviceWorker)).toEqual({ games: 5 });

    await chesscomTab(page).click();
    await expect(ratingLine(page)).toBeInViewport();
    await expect
      .poll(() => readRatingRequest(serviceWorker), { timeout: 2 * TIME_TO_NOTICE_MS })
      .toEqual({ hasAsked: true });
  });
});

test.describe("with the engine", () => {
  test.setTimeout(ENGINE_TIMEOUT_MS);

  const isEngineRunning = (serviceWorker) => serviceWorker.evaluate(() => chrome.offscreen.hasDocument());

  test("only starts it once a Lichess game is over, then stops it", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setLichessAccessToken(serviceWorker);
    const game = finishedGame("comeback");
    await openLichessGame(page, game);
    await expect(loadedPanel(page, "lichess")).toBeVisible();
    expect(await isEngineRunning(serviceWorker)).toBe(false);

    await finishLichessGame(page, game);

    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(true);
    await expect(card(page).getByRole("heading")).toHaveText("Losing, and you still won", {
      timeout: ENGINE_TIMEOUT_MS,
    });
    await expect(card(page)).toContainText("They put their bishop on c3, where your knight could take it.");
    await expect(card(page).getByRole("link", { name: "See how it went" })).toHaveAttribute(
      "href",
      /&from=card&move=29$/,
    );
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(false);
  });

  test("only starts it once a Chess.com game is over, then stops it", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.chesscom };
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    expect(await isEngineRunning(serviceWorker)).toBe(false);

    await finishChesscomGame(page, finishedGame("comeback"));

    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(true);
    await expect(card(page).getByRole("heading")).toHaveText(/^Down to \d+%, and you still won$/, {
      timeout: ENGINE_TIMEOUT_MS,
    });
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(false);
  });

  test("stops it as soon as the next game starts", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.chesscom };
    await serviceWorker.evaluate(() => {
      chrome.runtime.sendMessage = () => new Promise(() => {});
    });
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    await finishChesscomGame(page, finishedGame("heldUntil"));
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(true);

    await page.evaluate(() => {
      history.pushState(null, "", "/game/live/123456790");
      document.querySelector(".result-row").remove();
      document
        .querySelector(".board-layout-sidebar")
        .insertAdjacentHTML("beforeend", '<div class="resign-button-component"></div>');
    });

    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(false);
    await expect(card(page)).toHaveCount(0);
  });

  test("reads a finished game while another one is on in another tab", async ({
    page,
    context,
    api,
    serviceWorker,
  }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setLichessAccessToken(serviceWorker);
    const other = await context.newPage();
    await openLichessGame(other, { side: "white" });
    await expect(other.locator("body.playing")).toBeVisible();

    await reopenLichessGame(page, finishedGame("comeback"));

    await expect(card(page).getByRole("link")).toHaveAttribute("href", /&card=stockfish&/, {
      timeout: ENGINE_TIMEOUT_MS,
    });
    await expect(postgameTab(other)).toHaveCount(0);
  });

  test("stops it when the player leaves for a page without a panel", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setLichessAccessToken(serviceWorker);
    await serviceWorker.evaluate(() => {
      chrome.runtime.sendMessage = () => new Promise(() => {});
    });
    const game = finishedGame("comeback");
    await openLichessGame(page, game);
    await finishLichessGame(page, game);
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(true);

    await page.goto("https://lichess.org/training");

    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(false);
  });

  test("keeps reading for the other tabs when one of them closes", async ({ page, context, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setLichessAccessToken(serviceWorker);
    const others = [await context.newPage(), await context.newPage()];
    await Promise.all([page, ...others].map((tab) => reopenLichessGame(tab, finishedGame("comeback"))));
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(true);

    await page.close();

    for (const tab of others) {
      await expect(card(tab).getByRole("link")).toHaveAttribute("href", /&card=stockfish&/, {
        timeout: ENGINE_TIMEOUT_MS,
      });
    }
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(false);
  });

  test("never starts it for a player who isn't connected to Lichess", async ({ page, serviceWorker }) => {
    const exports = [];
    page.on("request", (request) => LICHESS_EXPORT_URL.test(request.url()) && exports.push(request.url()));
    await countEnginePages(serviceWorker);
    const game = finishedGame("comeback");
    await openLichessGame(page, game);
    await expect(page.locator(".ca_lichess")).toBeVisible();

    await finishLichessGame(page, game);
    await page.waitForTimeout(LICHESS_WAIT_MS);

    expect(exports).toEqual([]);
    expect(await serviceWorker.evaluate(() => self.enginePages)).toBe(0);
  });
});

const countEnginePages = (serviceWorker) =>
  serviceWorker.evaluate(() => {
    const createDocument = chrome.offscreen.createDocument.bind(chrome.offscreen);
    self.enginePages = 0;
    chrome.offscreen.createDocument = (options) => {
      self.enginePages++;
      return createDocument(options);
    };
  });
