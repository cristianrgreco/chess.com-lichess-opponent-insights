import { FINISHED_GAMES, finishedGame } from "../finished-games.js";
import {
  answerAnalysisWith,
  answerLichessSignIn,
  CHESSCOM_GAME_URL,
  expect,
  finishChesscomGame,
  finishLichessGame,
  LICHESS_GAME_URL,
  openLichessGame,
  readJson,
  routeModifiedPage,
  setLichessAccessToken,
  setRatingRequest,
  test,
} from "./fixtures.js";
import { findMisplacedText } from "./text-fit.js";

const LONG_OPENING_NAME = "Nimzo Indian Defense Reshevsky Variation";
const LONG_OPENING_LABELS = { en: "Nimzo Indian", ru: "Защита Нимцовича" };
const LICHESS_COLUMN_WIDTHS = [212, 218, 274, 307, 340];
const EXTRA_WIDTH_OF_THE_SITES_FONTS = { lichess: "0.4px", chesscom: "0.6px" };

const createOpening = (name, { win = 0, draw = 0, lose = 0 }) => ({
  name,
  insights: { totals: { win, draw, lose }, accuracy: 100 },
});
const otherOpenings = (length, totals) =>
  Array.from({ length }, (_, i) => createOpening(`Opening ${String.fromCharCode(65 + i)}`, totals));
const ends = (way) => ({ mateRate: 0, resignRate: 0, outOfTimeRate: 0, ...way });
const thinks = (start, taken) => Array(3).fill(Array.from({ length: 64 }, (_, i) => [start * (1 - i / 64), taken]));

const OPPONENTS = {
  "far below their peak and on tilt": {
    openings: [createOpening(LONG_OPENING_NAME, { win: 10, draw: 2, lose: 2 }), ...otherOpenings(15, { lose: 2 })],
    lose: ends({ outOfTimeRate: 1 }),
    moveTimes: thinks(5400, 125),
    performance: { currentRating: 1843, highestRating: 3187, currentLosingStreak: 58, tilt: true },
  },
  "close to their peak and winning": {
    openings: [createOpening(LONG_OPENING_NAME, { draw: 4, lose: 20 }), ...otherOpenings(22, { win: 1 })],
    lose: ends({ resignRate: 1 }),
    moveTimes: thinks(600, 8.8),
    performance: { currentRating: 2888, highestRating: 2987, currentWinningStreak: 64 },
  },
  "at their peak after losing once": {
    openings: [
      createOpening(LONG_OPENING_NAME, { win: 11, draw: 8, lose: 11 }),
      ...otherOpenings(15, { win: 1, lose: 1 }),
    ],
    lose: ends({ mateRate: 1 }),
    moveTimes: thinks(180, 2.5),
    performance: { currentRating: 2987, highestRating: 2987, currentLosingStreak: 1 },
  },
  "without a rating after winning once": {
    openings: [createOpening(LONG_OPENING_NAME, { draw: 20, lose: 14 }), ...otherOpenings(15, { win: 1, lose: 1 })],
    lose: ends(),
    moveTimes: [],
    performance: { currentRating: null, highestRating: null, currentWinningStreak: 1 },
  },
  "without a rating after losing twice": {
    openings: [createOpening(LONG_OPENING_NAME, { win: 32, draw: 1, lose: 1 }), ...otherOpenings(15, { lose: 1 })],
    lose: ends(),
    moveTimes: thinks(60, 0.5),
    performance: { currentRating: null, highestRating: null, currentLosingStreak: 2 },
  },
};

function createAnalytics({ openings, lose, moveTimes, performance }) {
  return {
    games: { stats: { win: lose, lose }, openings, moveTimes },
    performance: {
      totalNumberOfGames: 1000,
      totalNumberOfDisconnects: 125,
      currentWinningStreak: 0,
      currentLosingStreak: 0,
      tilt: false,
      ...performance,
    },
    latestPuzzleRating: { value: 3187 },
  };
}

const widenText = (page, site) =>
  page.addStyleTag({
    content: `.ca_panel * { letter-spacing: ${EXTRA_WIDTH_OF_THE_SITES_FONTS[site]} !important }`,
  });
const setColumnWidth = (page, width) =>
  page.locator(".round__side").evaluate((column, pixels) => (column.style.width = `${pixels}px`), width);

async function expectTextToFit(panel, options) {
  const fit = () => findMisplacedText(panel, options);
  await expect.poll(fit).toEqual([]);
}

const cardOverflow = (card) =>
  card.evaluate((root) => {
    const linesOf = (element) => Math.round(element.offsetHeight / parseFloat(getComputedStyle(element).lineHeight));
    const bottomOf = (element) => element.getBoundingClientRect().bottom;
    const rightOf = (element) => element.getBoundingClientRect().right;
    const leftOf = (element) => element.getBoundingClientRect().left;
    const [title, text, button] = ["h2", "p", ".ca_button"].map((selector) => root.querySelector(selector));
    const room = root.parentElement.getBoundingClientRect();
    const rating = root.querySelector(".ca_rating");
    return [
      linesOf(button.querySelector("span")) > 1 && "the button wraps",
      bottomOf(text) > button.getBoundingClientRect().top && "the text reaches the button",
      bottomOf(title) > text.getBoundingClientRect().top && "the title reaches the text",
      title.getBoundingClientRect().top < room.top && "the title sticks out at the top",
      bottomOf(rating ?? button) > room.bottom && "the card sticks out at the bottom",
      rating &&
        rightOf(rating.querySelector("a + a")) > leftOf(rating.querySelector("button")) &&
        "the rating links reach the cross",
    ].filter(Boolean);
  });

const CARD_GROUPS = 4;
const TOP_OF_CHESSCOMS_AD = 249;
const ENGINE_CARDS = readJson("data", "longest-engine-cards.json");
const HEADLINES = readJson("data", "headlines.json");
const groupsOfGames = Array.from({ length: CARD_GROUPS }, (_, group) =>
  FINISHED_GAMES.filter((game, i) => i % CARD_GROUPS === group),
);

for (const extensionLanguage of ["en", "ru"]) {
  test.describe(`the longest cards after a game in ${extensionLanguage}`, () => {
    test.use({ extensionLanguage });

    test.beforeEach(async ({ page, api, serviceWorker }) => {
      await answerAnalysisWith(serviceWorker, null);
      api.userAnalytics = {
        status: 200,
        body: createAnalytics(OPPONENTS["far below their peak and on tilt"]),
      };
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    test("fit on Lichess when the engine has the most to say", async ({ page, serviceWorker }) => {
      await setLichessAccessToken(serviceWorker);
      const [game] = FINISHED_GAMES;
      for (const engineCard of ENGINE_CARDS.filter(({ language }) => language === extensionLanguage)) {
        await answerAnalysisWith(serviceWorker, engineCard);
        await openLichessGame(page, game);
        await widenText(page, "lichess");
        const panel = page.locator(".ca_lichess");
        await expect(panel.locator(".ca_score")).toBeVisible();
        await finishLichessGame(page, game);
        const card = panel.locator(".ca_postgame");
        await expect(card.getByRole("heading")).toHaveText(engineCard.words.title);

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          await test.step(`${engineCard.words.text} at ${width}px`, async () => {
            await expect.poll(() => cardOverflow(card)).toEqual([]);
            await expectTextToFit(panel, { mayWrap: true });
          });
        }
      }
    });

    test("fit on Lichess while Stockfish reads the game", async ({ page, serviceWorker }) => {
      await setLichessAccessToken(serviceWorker);
      await serviceWorker.evaluate(() => {
        chrome.runtime.sendMessage = ({ payload }) => {
          self.tellProgress = (progress) =>
            chrome.tabs.sendMessage(payload.tabId, { action: "POSTGAME_PROGRESS", ...progress });
          return new Promise(() => {});
        };
      });
      const [game] = FINISHED_GAMES;
      await openLichessGame(page, game);
      await widenText(page, "lichess");
      await finishLichessGame(page, game);
      const panel = page.locator(".ca_lichess");
      const outline = panel.locator(".ca_postgame[role='status']");
      await expect(outline).toBeVisible();
      await expect.poll(() => serviceWorker.evaluate(() => typeof self.tellProgress)).toEqual("function");

      for (const progress of [{ read: 151, total: 152 }, { isExplaining: true }]) {
        await serviceWorker.evaluate((sent) => self.tellProgress(sent), progress);
        await expect(outline.locator(".ca_postgame__step")).not.toHaveText(/Starting|Запускаем/);
        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          await test.step(`${JSON.stringify(progress)} at ${width}px`, () => expectTextToFit(panel, { mayWrap: true }));
        }
      }
    });

    for (const [description, games] of Object.entries({ "": 0, " and the rating links": 5 })) {
      test(`fit the narrowest Lichess column with any headline${description}`, async ({ page, serviceWorker }) => {
        const [engineCard] = ENGINE_CARDS;
        const game = finishedGame("whatWon");
        await setLichessAccessToken(serviceWorker);
        await setRatingRequest(serviceWorker, { games });
        await answerAnalysisWith(serviceWorker, engineCard);
        await openLichessGame(page, game);
        await widenText(page, "lichess");
        await setColumnWidth(page, LICHESS_COLUMN_WIDTHS[0]);
        await finishLichessGame(page, game);
        const card = page.locator(".ca_postgame");
        const heading = card.getByRole("heading");
        await expect(heading).toHaveText(engineCard.words.title);
        await expect(card.locator(".ca_rating")).toHaveCount(games ? 1 : 0);

        for (const headline of HEADLINES[extensionLanguage]) {
          await heading.evaluate((element, text) => (element.textContent = text), headline);
          expect(await cardOverflow(card), headline).toEqual([]);
          expect(await findMisplacedText(page.locator(".ca_lichess"), { mayWrap: true }), headline).toEqual([]);
        }
      });
    }

    test("fit on Lichess with the rating links", async ({ page, serviceWorker }) => {
      await setLichessAccessToken(serviceWorker);
      const game = finishedGame("whatWon");
      for (const engineCard of ENGINE_CARDS.filter(({ language }) => language === extensionLanguage)) {
        await answerAnalysisWith(serviceWorker, engineCard);
        await openLichessGame(page, game);
        await widenText(page, "lichess");
        const panel = page.locator(".ca_lichess");
        await expect(panel.locator(".ca_score")).toBeVisible();
        await setRatingRequest(serviceWorker, { games: 5 });
        await finishLichessGame(page, game);
        const card = panel.locator(".ca_postgame");
        await expect(card.locator(".ca_rating")).toBeVisible();

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          await test.step(`${engineCard.words.text} at ${width}px`, async () => {
            await expect.poll(() => cardOverflow(card)).toEqual([]);
            await expectTextToFit(panel, { mayWrap: true });
          });
        }
      }
    });

    test("fit on Chess.com with the rating links", async ({ page, serviceWorker }) => {
      for (const engineCard of ENGINE_CARDS.filter(({ language }) => language === extensionLanguage)) {
        await answerAnalysisWith(serviceWorker, engineCard);
        await page.goto(CHESSCOM_GAME_URL);
        await widenText(page, "chesscom");
        const panel = page.locator(".ca_chesscom");
        await expect(panel.locator(".ca_score")).toBeVisible();
        await setRatingRequest(serviceWorker, { games: 5 });
        await finishChesscomGame(page, finishedGame("whatWon"));
        const card = panel.locator(".ca_postgame");
        const rating = card.locator(".ca_rating");
        await expect(rating).toBeVisible();
        await expect.poll(() => cardOverflow(card)).toEqual([]);
        await expectTextToFit(card, { mayWrap: true });
        const { y, height } = await rating.boundingBox();
        expect(y + height, engineCard.words.text).toBeLessThan(TOP_OF_CHESSCOMS_AD);
      }
    });

    test("fit on Chess.com when the engine has the most to say", async ({ page, serviceWorker }) => {
      for (const engineCard of ENGINE_CARDS.filter(({ language }) => language === extensionLanguage)) {
        await answerAnalysisWith(serviceWorker, engineCard);
        await page.goto(CHESSCOM_GAME_URL);
        await widenText(page, "chesscom");
        const panel = page.locator(".ca_chesscom");
        await expect(panel.locator(".ca_score")).toBeVisible();
        await finishChesscomGame(page, FINISHED_GAMES[0]);
        const card = panel.locator(".ca_postgame");
        await expect(card.getByRole("heading")).toHaveText(engineCard.words.title);
        await expect.poll(() => cardOverflow(card)).toEqual([]);
        await expectTextToFit(card, { mayWrap: true });
        const { y, height } = await card.getByRole("link").boundingBox();
        expect(y + height, engineCard.words.text).toBeLessThan(TOP_OF_CHESSCOMS_AD);
      }
    });

    for (const games of groupsOfGames) {
      const kinds = games.map(({ kind }) => kind).join(", ");

      test(`fit on Lichess: ${kinds}`, async ({ page, serviceWorker }) => {
        await setLichessAccessToken(serviceWorker);
        for (const game of games) {
          await answerAnalysisWith(serviceWorker, game.engineCard ?? null);
          await openLichessGame(page, game);
          await widenText(page, "lichess");
          const panel = page.locator(".ca_lichess");
          await expect(panel.locator(".ca_score")).toBeVisible();
          await finishLichessGame(page, game);
          const card = panel.locator(".ca_postgame");
          await expect(card.getByRole("link")).toBeVisible();

          for (const width of LICHESS_COLUMN_WIDTHS) {
            await setColumnWidth(page, width);
            await test.step(`${game.kind} at ${width}px`, async () => {
              await expect.poll(() => cardOverflow(card)).toEqual([]);
              await expectTextToFit(panel, { mayWrap: true });
            });
          }
        }
      });

      test(`fit on Chess.com: ${kinds}`, async ({ page, serviceWorker }) => {
        for (const game of games) {
          await answerAnalysisWith(serviceWorker, game.engineCard ?? null);
          await page.goto(CHESSCOM_GAME_URL);
          await widenText(page, "chesscom");
          const panel = page.locator(".ca_chesscom");
          await expect(panel.locator(".ca_score")).toBeVisible();
          await finishChesscomGame(page, game);
          const card = panel.locator(".ca_postgame");
          await expect(card.getByRole("link")).toBeVisible();

          await test.step(game.kind, async () => {
            await expect.poll(() => cardOverflow(card)).toEqual([]);
            await expectTextToFit(card, { mayWrap: true });
          });
        }
      });
    }
  });

  test.describe(`the longest phrases in ${extensionLanguage}`, () => {
    test.use({ extensionLanguage });
    const longOpeningName = LONG_OPENING_LABELS[extensionLanguage];

    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    for (const [description, opponent] of Object.entries(OPPONENTS)) {
      test(`stay on one line on Lichess for an opponent ${description}`, async ({ page, api, serviceWorker }) => {
        api.userAnalytics = { status: 200, body: createAnalytics(opponent) };
        await setLichessAccessToken(serviceWorker);
        await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
          html.replace("player white", "player black"),
        );
        await page.goto(LICHESS_GAME_URL);
        await widenText(page, "lichess");
        const panel = page.locator(".ca_lichess");
        await expect(panel.locator(".ca_score")).toBeVisible();

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          for (const tab of await panel.getByRole("tab").all()) {
            await tab.click();
            await test.step(`${await tab.textContent()} at ${width}px`, () =>
              expectTextToFit(panel, { longOpeningName }));
          }
        }
      });

      test(`stay on one line on Chess.com for an opponent ${description}`, async ({ page, api }) => {
        api.userAnalytics = { status: 200, body: createAnalytics(opponent) };
        await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
          html.replace("clock-white", "clock-black"),
        );
        await page.goto(CHESSCOM_GAME_URL);
        await widenText(page, "chesscom");
        const panel = page.locator(".ca_chesscom");
        await expect(panel.locator(".ca_score")).toBeVisible();

        for (const height of [720, 1000]) {
          await page.setViewportSize({ width: 1280, height });
          await test.step(`${height}px tall`, () => expectTextToFit(panel, { longOpeningName }));
        }
      });
    }

    test("stay on one line on Lichess while loading", async ({ page, api, serviceWorker }) => {
      api.hold();
      await setLichessAccessToken(serviceWorker);
      await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
        html.replace("player white", "player black"),
      );
      await page.goto(LICHESS_GAME_URL);
      await widenText(page, "lichess");
      const panel = page.locator(".ca_lichess");
      await expect(panel.getByRole("status")).toBeVisible();

      for (const width of LICHESS_COLUMN_WIDTHS) {
        await setColumnWidth(page, width);
        for (const tab of await panel.getByRole("tab").all()) {
          await tab.click();
          await test.step(`${await tab.textContent()} at ${width}px`, () => expectTextToFit(panel));
        }
      }
    });

    test("stay on one line on Chess.com while loading", async ({ page, api }) => {
      api.hold();
      await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
        html.replace("clock-white", "clock-black"),
      );
      await page.goto(CHESSCOM_GAME_URL);
      await widenText(page, "chesscom");
      const panel = page.locator(".ca_chesscom");
      await panel.locator(".ca_chesscom__handle").click();

      for (const height of [720, 1000]) {
        await page.setViewportSize({ width: 1280, height });
        await test.step(`${height}px tall`, () => expectTextToFit(panel));
      }
    });

    for (const [state, arrange] of Object.entries({
      connect: async () => {},
      expired: ({ serviceWorker }) => setLichessAccessToken(serviceWorker, "old-access-token", 1000),
      refused: async ({ panel, serviceWorker }) => {
        await answerLichessSignIn(serviceWorker, { approve: false });
        await panel.getByRole("button").click();
        await expect(panel.getByRole("alert")).toBeVisible();
      },
      waiting: async ({ panel, serviceWorker }) => {
        await serviceWorker.evaluate(() => (chrome.identity.launchWebAuthFlow = () => new Promise(() => {})));
        await panel.getByRole("button").click();
        await expect(panel.getByRole("button")).toBeDisabled();
      },
    })) {
      test(`leave room for each other when signing in to Lichess: ${state}`, async ({ page, serviceWorker }) => {
        const panel = page.locator(".ca_lichess");
        if (state !== "expired") await page.goto(LICHESS_GAME_URL);
        await arrange({ panel, serviceWorker });
        if (state === "expired") await page.goto(LICHESS_GAME_URL);
        await expect(panel.locator(".ca_sign_in")).toBeVisible();
        await widenText(page, "lichess");

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          await test.step(`${width}px`, () => expectTextToFit(panel, { mayWrap: true, longOpeningName }));
        }
      });
    }
  });
}
