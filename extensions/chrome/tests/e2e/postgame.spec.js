import { setBoard } from "./chesscom-board.js";
import { finishedGame } from "../finished-games.js";
import {
  CHESSCOM_GAME_URL,
  expect,
  loadedPanel,
  readJson,
  routeModifiedPage,
  setLichessAccessToken,
  setRatingRequest,
  test,
} from "./fixtures.js";
import {
  answerAnalysisWith,
  finishChesscomGame,
  finishLichessGame,
  LICHESS_EXPORT_URL,
  LICHESS_WIDEST_COLUMN,
  openFinishedLichessGame,
  openLichessGame,
  reopenLichessGame,
} from "./games.js";
import { expectToStandOut, lowestTextContrast, runningAnimations } from "./measure.js";

const ENGINE_TIMEOUT_MS = 90_000;
const TOP_OF_CHESSCOMS_AD = 249;
const ACCESSIBLE_CONTRAST = 4.5;

const analytics = {
  lichess: readJson("data", "lichess-analytics.json"),
  chesscom: readJson("data", "chesscom-analytics.json"),
};
const { version } = readJson("..", "..", "manifest.json");
const postgameTab = (page) => page.getByRole("tab", { name: "Review" });
const card = (page) => page.locator(".ca_postgame");
const backgroundOf = (element) => getComputedStyle(element).backgroundColor;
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
    await openLichessGame(page, { ...game, width: LICHESS_WIDEST_COLUMN });
    const panel = loadedPanel(page, "lichess");
    await expect(panel.getByRole("tab")).toHaveText(["Results", "Openings", "Finishes", "Clock"]);
    await panel.getByRole("tab", { name: "Openings" }).click();
    await panel.getByRole("tab", { name: "Results" }).click();
    const height = await heightOf(panel);
    const chat = await page.locator(".mchat").boundingBox();

    await finishLichessGame(page, game);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("tab")).toHaveText(["Results", "Openings", "Finishes", "Clock", "Review"]);
    await expect(card(page).getByRole("heading")).toHaveText("You missed checkmate");
    const link = card(page).getByRole("link", { name: "Find the mate" });
    await expect(link).toHaveAttribute(
      "href",
      /^https:\/\/chessgameinsights\.com\/lichess\/abcd1234#side=.*&card=stockfish&from=card&version=[\d.]+$/,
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
    await openLichessGame(page, { ...game, width: 222 });
    const panel = loadedPanel(page, "lichess");
    const height = await heightOf(panel);

    await finishLichessGame(page, game);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(postgameTab(page)).toHaveText("");
    await expect(card(page).getByRole("link")).toBeVisible();
    expect(await heightOf(panel)).toEqual(height);
    await expect(panel).toHaveScreenshot("lichess-narrow.png");
  });

  test("says how far Stockfish has got while it reads the game", async ({ page, serviceWorker }) => {
    await serviceWorker.evaluate(() => {
      chrome.runtime.sendMessage = ({ payload }) =>
        new Promise((resolve) => Object.assign(self, { reading: payload.page, answerAnalysis: resolve }));
    });
    const game = finishedGame("whatWon");
    await openLichessGame(page, game);
    const panel = loadedPanel(page, "lichess");
    const height = await heightOf(panel);

    await finishLichessGame(page, game);

    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    const outline = page.locator(".ca_postgame--outline");
    await expect(outline).toContainText("Starting Stockfish");
    await expect.poll(() => serviceWorker.evaluate(() => typeof self.answerAnalysis)).toEqual("function");
    await serviceWorker.evaluate(() => {
      const progress = { read: 24, total: 76, share: 0.06, looked: 230_000 };
      const { tabId, documentId } = self.reading;
      chrome.tabs.sendMessage(tabId, { action: "POSTGAME_PROGRESS", ...progress }, { documentId });
    });
    await expect(outline).toContainText("Reading your game");
    await expect(outline).toContainText("Move 12 of 38");
    expect(await heightOf(panel)).toEqual(height);
    await expect(panel).toHaveScreenshot("lichess-reading.png");
    await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
    await expectToStandOut(page, [".ca_postgame__progress", ".ca_postgame__progress span"]);
    await serviceWorker.evaluate(() => self.answerAnalysis(null));
    await expect(card(page).getByRole("heading")).toHaveText("What won it for you?");
  });

  test("links to the website when Lichess is busy, and keeps the tab", async ({ page }) => {
    const game = finishedGame("whatWon");
    await openLichessGame(page, game);
    await expect(loadedPanel(page, "lichess")).toBeVisible();
    await finishLichessGame(page, game, { status: 429 });

    await expect(card(page).getByRole("heading")).toHaveText("What decided it?");
    await expect(postgameTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(card(page).getByRole("link", { name: "See your game" })).toHaveAttribute(
      "href",
      `https://chessgameinsights.com/lichess/abcd1234#side=${game.side}`,
    );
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

  test("starts with the card when a finished game is reloaded, without asking Lichess for it again", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.seen = [];
      new MutationObserver(() => {
        const tab = document.querySelector(".ca_tabs [aria-selected=true]")?.textContent;
        const state = `${tab}: ${document.querySelector(".ca_postgame h2")?.textContent}`;
        if (tab && state !== window.seen.at(-1)) window.seen.push(state);
      }).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });
    });
    const exports = [];
    page.on("request", (request) => LICHESS_EXPORT_URL.test(request.url()) && exports.push(request.url()));
    await reopenLichessGame(page, finishedGame("missedMate"));
    await expect(card(page).getByRole("link")).toBeVisible();
    const seen = () => page.evaluate(() => window.seen);
    expect(await seen()).toEqual(["Review: Reading your game", "Review: You missed checkmate"]);
    expect(exports).toHaveLength(1);

    await page.reload();

    await expect(card(page).getByRole("link")).toBeVisible();
    await expect(loadedPanel(page, "lichess")).toContainText("Peak");
    expect(await seen()).toEqual(["Review: You missed checkmate"]);
    expect(exports).toHaveLength(1);
  });

  test("shows the card on the analysis page of a finished game", async ({ page }) => {
    const game = finishedGame("missedMate");
    await openFinishedLichessGame(page, { ...game, width: LICHESS_WIDEST_COLUMN });

    await expect(card(page).getByRole("heading")).toHaveText("You missed checkmate");
    const panel = page.locator(".game__meta + div .ca_lichess--finished");
    const { y: top } = await panel.boundingBox();
    const { y: topOfChat } = await page.locator(".mchat").boundingBox();
    expect(topOfChat - (await bottomOf(panel))).toEqual(top - (await bottomOf(page.locator(".game__meta"))));
    await expect(panel).toHaveScreenshot("lichess-finished.png");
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
    await expect(link).toHaveAttribute("href", `${engineCard.address}&version=${version}`);
    expect(await bottomOf(link)).toBeLessThan(TOP_OF_CHESSCOMS_AD);
    expect(await lowestTextContrast(page, ".ca_postgame")).toBeGreaterThanOrEqual(ACCESSIBLE_CONTRAST);
    await expect(panel).toHaveScreenshot("chesscom-open.png");

    const clock = panel.locator(".ca_clock").last();
    await clock.scrollIntoViewIfNeeded();
    expect(await bottomOf(clock)).toBeLessThanOrEqual(720);
  });

  test("moves the panel's arrow clear of Chess.com's ad, only while the ad covers it", async ({ page }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const panel = loadedPanel(page, "chesscom");
    await expect(panel).toBeVisible();
    const arrowAt = (place) => panel.locator(`.ca_chesscom__handle[data-chevron="${place}"]`);
    const topOfArrow = () => panel.locator(".ca_chesscom__chevron").evaluate((el) => el.getBoundingClientRect().top);
    const cover = (id, style) =>
      page.evaluate(
        ([id, style]) => {
          const element = Object.assign(document.createElement("div"), { id });
          element.style.cssText = `position: fixed; z-index: 1000; ${style}`;
          document.body.append(element);
        },
        [id, style],
      );
    const uncover = (id) => page.evaluate((id) => document.getElementById(id).remove(), id);
    const ad = `top: ${TOP_OF_CHESSCOMS_AD}px; right: 368px; width: 300px; height: 282px; background: #262421`;
    const usualTop = await topOfArrow();

    await cover("ad", ad);
    await expect(arrowAt("top")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    expect(await topOfArrow()).toEqual(20);
    await uncover("ad");
    await expect(arrowAt("middle")).toBeVisible();

    await finishChesscomGame(page, finishedGame("theyMissedPiece"));
    await expect(card(page).getByRole("link")).toBeVisible();
    expect(await topOfArrow()).toEqual(usualTop);

    await cover("ad", ad);
    await expect(arrowAt("top")).toBeVisible();
    expect(await topOfArrow()).toEqual(20);
    await expect(panel).toHaveScreenshot("chesscom-ad.png");
    await uncover("ad");
    await expect(arrowAt("middle")).toBeVisible();
    expect(await topOfArrow()).toEqual(usualTop);

    await cover("dialog", "inset: 0; background: rgb(0 0 0 / 70%)");
    await page.waitForTimeout(500);
    expect(await topOfArrow()).toEqual(usualTop);
  });

  test("leaves the board and the button blank, and shining, while it reads the game", async ({
    page,
    serviceWorker,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await serviceWorker.evaluate(() => void (chrome.runtime.sendMessage = () => new Promise(() => {})));
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();

    await finishChesscomGame(page, finishedGame("theyMissedPiece"));

    const blankColour = await card(page).locator(".ca_position--blank").evaluate(backgroundOf);
    await expect(card(page).locator(".ca_postgame__blank-button")).toHaveCSS("background-color", blankColour);
    expect(await runningAnimations(page, "ca_shine")).toEqual(2);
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

  test("shows the whole card beside a closed panel, and again after a reload if it was closed", async ({
    page,
    serviceWorker,
  }) => {
    await page.goto(CHESSCOM_GAME_URL);
    const panel = loadedPanel(page, "chesscom");
    const floating = page.locator(".ca_chesscom__floating-card");
    await panel.locator(".ca_chesscom__handle").click();
    await expect(panel).toHaveAttribute("data-open", "false");

    await finishChesscomGame(page, finishedGame("heldUntil"));

    await expect(floating.getByRole("heading")).toHaveText("What decided it?");
    await expect(floating.getByRole("link")).toHaveAttribute(
      "href",
      /^https:\/\/chessgameinsights\.com\/chesscom\/123456789#side=/,
    );
    await expect(panel).toHaveAttribute("data-open", "false");
    await expect(page).toHaveScreenshot("chesscom-closed.png");

    await floating.getByRole("button", { name: "Close" }).click();
    await expect(floating).toBeHidden();
    await expect(panel.locator(".ca_chesscom__handle")).toBeInViewport({ ratio: 1 });

    await page.reload();
    await expect(panel).toHaveAttribute("data-open", "false");
    const game = finishedGame("theyMissedPiece");
    await answerAnalysisWith(serviceWorker, game.engineCard);
    await finishChesscomGame(page, game);
    await expect(floating).toBeInViewport();
    await expect(floating.locator(".ca_position")).toBeHidden();
    const move = await floating.locator(".ca_move").first().boundingBox();
    await page.mouse.move(move.x + move.width / 2, move.y + move.height / 2);
    await expect(floating.locator(".ca_move--lit")).toHaveCount(0);

    await panel.locator(".ca_chesscom__handle").click();
    await expect(panel).toHaveAttribute("data-open", "true");
    await expect(floating).toBeHidden();
    await expect(card(page)).toBeInViewport();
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

  test("keeps the words on its button in Windows' high-contrast mode", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();

    await finishChesscomGame(page, finishedGame("missedMate"));

    await expect(card(page).getByRole("link")).toHaveScreenshot("chesscom-button-high-contrast.png");
  });
});

test.describe("asking for a rating", () => {
  const game = finishedGame("theyMissedPiece");
  const COLUMN_ON_A_LAPTOP = 326;
  const STORE_PAGES = [
    ["Rate us", "reviews"],
    ["Report a problem", "support"],
  ];
  const PLAY = {
    lichess: async (page) => {
      await openLichessGame(page, { ...game, width: COLUMN_ON_A_LAPTOP });
      await expect(loadedPanel(page, "lichess")).toBeVisible();
      await finishLichessGame(page, game);
    },
    chesscom: async (page) => {
      await page.goto(CHESSCOM_GAME_URL);
      await expect(loadedPanel(page, "chesscom")).toBeVisible();
      await finishChesscomGame(page, game);
    },
  };
  const ratingLine = (page) => page.locator(".ca_rating");

  test.use({ viewport: { width: 1280, height: 720 } });

  test.beforeEach(async ({ page, serviceWorker }) => {
    await setLichessAccessToken(serviceWorker);
    await answerAnalysisWith(serviceWorker, game.engineCard);
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  for (const [site, play] of Object.entries(PLAY)) {
    test(`fits under the card on ${site}`, async ({ page, api, serviceWorker }) => {
      api.userAnalytics = { status: 200, body: analytics[site] };
      await setRatingRequest(serviceWorker, { games: 5 });
      await play(page);

      await expect(ratingLine(page)).toBeVisible();
      expect(await lowestTextContrast(page, ".ca_postgame")).toBeGreaterThanOrEqual(ACCESSIBLE_CONTRAST);
      await expect(loadedPanel(page, site)).toHaveScreenshot(`${site}-rating.png`);
    });
  }

  test("is halfway between the button and the panel's edge where the title is above the board", async ({
    page,
    api,
    serviceWorker,
  }) => {
    api.userAnalytics = { status: 200, body: analytics.lichess };
    await setRatingRequest(serviceWorker, { games: 5 });
    await PLAY.lichess(page);
    await expect(ratingLine(page)).toBeVisible();

    const link = await ratingLine(page).getByRole("link", { name: "Rate us" }).locator("span").boundingBox();
    const above = link.y - (await bottomOf(card(page).locator(".ca_button")));
    const below = (await bottomOf(loadedPanel(page, "lichess"))) - link.y - link.height;

    expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
  });

  test("starts after five games, and only stops when it's closed", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.chesscom };
    await setRatingRequest(serviceWorker, { games: 4 });
    await PLAY.chesscom(page);
    await expect(card(page).getByRole("link")).toHaveCount(1);

    await PLAY.chesscom(page);
    await page.evaluate(() => document.addEventListener("click", (event) => event.preventDefault()));
    for (const [name, storePage] of STORE_PAGES) {
      const link = ratingLine(page).getByRole("link", { name });
      await expect(link).toHaveAttribute("href", new RegExp(`/ldopalelffalhfdpfnljnepkglbocdgg/${storePage}$`));
      await link.click();
      await expect(link).toBeVisible();
    }

    await PLAY.chesscom(page);
    await ratingLine(page).getByRole("button", { name: "Don’t ask again" }).click();
    await expect(ratingLine(page)).toHaveCount(0);

    await PLAY.chesscom(page);
    await expect(card(page).getByRole("link")).toHaveCount(1);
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
      /&from=card&move=29&answers=1[\w*.-]+&version=[\d.]+$/,
    );
    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(false);

    await serviceWorker.evaluate(() => {
      chrome.offscreen.createDocument = async () => {
        throw new Error("The game was read again");
      };
    });
    await openFinishedLichessGame(page, game);

    await expect(page.locator(".ca_lichess--finished").getByRole("heading")).toHaveText("Losing, and you still won");
    await expect(card(page).getByRole("link")).toHaveAttribute("href", /&card=stockfish&/);
  });

  test("only starts it once a Chess.com game is over, then stops it", async ({ page, api, serviceWorker }) => {
    api.userAnalytics = { status: 200, body: analytics.chesscom };
    await page.goto(CHESSCOM_GAME_URL);
    await expect(loadedPanel(page, "chesscom")).toBeVisible();
    expect(await isEngineRunning(serviceWorker)).toBe(false);

    await finishChesscomGame(page, finishedGame("comeback"));

    await expect.poll(() => isEngineRunning(serviceWorker)).toBe(true);
    await expect(card(page).getByRole("heading")).toHaveText("Losing, and you still won", {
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

    await page.evaluate(() => history.pushState(null, "", "/game/live/123456790"));
    await page.evaluate(setBoard, { white: "AnotherOpponent" });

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
});
