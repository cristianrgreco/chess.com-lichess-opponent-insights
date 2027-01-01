import { createAnalytics, createOpening } from "../analytics.js";
import { fitsBesideTheBoard } from "../../src/postgame/fits-beside-the-board.js";
import { LANGUAGES, readMessages } from "../chrome-messages.js";
import { FINISHED_GAMES } from "../finished-games.js";
import {
  answerLichessSignIn,
  CHESSCOM_GAME_URL,
  expect,
  giveOpponentBlack,
  LICHESS_GAME_URL,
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
  openFinishedLichessGame,
  openLichessGame,
} from "./games.js";
import { findMisplacedText } from "./measure.js";

const LONG_OPENING_NAME = "Nimzo Indian Defense Reshevsky Variation";
const LONG_OPENING_LABELS = { en: "Nimzo-Indian", ru: "Защита Нимцовича" };
const LICHESS_WIDE_COLUMNS = [345, 350];
const NARROWEST_COMMON_COLUMN = 250;
const LICHESS_COLUMN_WIDTHS = [212, 218, NARROWEST_COMMON_COLUMN, 274, 300, 304, 330, ...LICHESS_WIDE_COLUMNS];
const LICHESS_COLUMN_WITH_EVERY_NUMBER = 300;
const EXTRA_WIDTH_OF_THE_SITES_FONTS = { lichess: "0.4px", chesscom: "0.6px" };

const LONG_VARIATIONS = { "Accelerated Fianchetto Counterattack": 5, "Two Knights Defense": 4, "Neo-Classical": 3 };

const createVariedOpening = (name, results) => createOpening(name, { ...results, variations: LONG_VARIATIONS });

const READING_STEPS = [
  { read: 151, total: 153, looked: 1_520_000 },
  { movesAhead: 10, looked: 5_430_000 },
  { move: 5, movesAhead: 10, looked: 7_650_000 },
  { move: 126, movesAhead: 10, looked: 12_340_000 },
];

const hundredthsOfAMillion = (count) => (count / 1_000_000).toFixed(2).split(".")[1];

const otherOpenings = (length, totals) =>
  Array.from({ length }, (_, i) => createOpening(`Opening ${String.fromCharCode(65 + i)}`, totals));
const ends = (way) => ({ mateRate: 0, resignRate: 0, outOfTimeRate: 0, ...way });
const thinks = (start, taken) => Array(3).fill(Array.from({ length: 64 }, (_, i) => [start * (1 - i / 64), taken]));

const OPPONENTS = {
  "far below their peak and on tilt": {
    openings: [
      createVariedOpening(LONG_OPENING_NAME, { win: 10, draw: 2, lose: 2 }),
      ...otherOpenings(15, { lose: 2 }),
    ],
    lose: ends({ outOfTimeRate: 1 }),
    moveTimes: thinks(5400, 125),
    performance: { currentRating: 1843, highestRating: 3187, currentLosingStreak: 58, tilt: true },
  },
  "close to their peak and winning": {
    openings: [createVariedOpening(LONG_OPENING_NAME, { draw: 4, lose: 20 }), ...otherOpenings(22, { win: 1 })],
    lose: ends({ resignRate: 1 }),
    moveTimes: thinks(600, 8.8),
    performance: { currentRating: 2888, highestRating: 2987, currentWinningStreak: 64 },
  },
  "at their peak after losing once": {
    openings: [
      createVariedOpening(LONG_OPENING_NAME, { win: 11, draw: 8, lose: 11 }),
      ...otherOpenings(15, { win: 1, lose: 1 }),
    ],
    lose: ends({ mateRate: 1 }),
    moveTimes: thinks(180, 2.5),
    performance: { currentRating: 2987, highestRating: 2987, currentLosingStreak: 1 },
  },
  "without a rating after winning once": {
    openings: [
      createVariedOpening(LONG_OPENING_NAME, { draw: 20, lose: 14 }),
      ...otherOpenings(15, { win: 1, lose: 1 }),
    ],
    lose: ends(),
    moveTimes: [],
    performance: { currentRating: null, highestRating: null, currentWinningStreak: 1 },
  },
  "without any games": {
    openings: [],
    lose: ends(),
    moveTimes: [],
    performance: { currentRating: 2987, highestRating: 2987, totalNumberOfGames: 0, totalNumberOfDisconnects: 0 },
  },
  "without a rating after losing twice": {
    openings: [
      createVariedOpening(LONG_OPENING_NAME, { win: 32, draw: 1, lose: 1 }),
      ...otherOpenings(15, { lose: 1 }),
    ],
    lose: ends(),
    moveTimes: thinks(60, 0.5),
    performance: { currentRating: null, highestRating: null, currentLosingStreak: 2 },
  },
};

const describeOpponent = ({ lose, performance, ...games }) =>
  createAnalytics({
    ...games,
    win: lose,
    lose,
    performance: {
      totalNumberOfGames: 1000,
      totalNumberOfDisconnects: 125,
      currentWinningStreak: 0,
      ...performance,
    },
    puzzles: { value: 3187 },
    accuracy: { average: 100, numberOfGames: 20 },
  });

const widenText = (page, site) =>
  page.addStyleTag({
    content: `.ca_panel * { letter-spacing: ${EXTRA_WIDTH_OF_THE_SITES_FONTS[site]} !important }`,
  });
const countFacts = (panel) =>
  panel
    .locator(".ca_facts")
    .evaluate(
      (row) =>
        Array.from(row.children).filter(
          (fact) => fact.getBoundingClientRect().bottom <= row.getBoundingClientRect().bottom,
        ).length,
    );
const setColumnWidthAndSettle = (page, width) =>
  page.locator(".round__side, .analyse__side").evaluate(async (column, pixels) => {
    column.style.width = `${pixels}px`;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, width);

async function expectTextToFit(panel, options) {
  const fit = () => findMisplacedText(panel, options);
  await expect.poll(fit).toEqual([]);
}

const TOP_OF_CHESSCOMS_AD = 249;
const [ANY_GAME] = FINISHED_GAMES;
const ENGINE_CARDS = readJson("data", "longest-engine-cards.json");
const HEADLINES = readJson("data", "headlines.json");

const findOverflow = (card, words, lowest) =>
  card.evaluate(
    (root, { title, text, button, lowestEnd }) => {
      const ROUNDING = 1;
      const linesOf = (element) => Math.round(element.offsetHeight / parseFloat(getComputedStyle(element).lineHeight));
      const topOf = (element) => element.getBoundingClientRect().top;
      const bottomOf = (element) => element.getBoundingClientRect().bottom;
      const leftOf = (element) => element.getBoundingClientRect().left;
      const rightOf = (element) => element.getBoundingClientRect().right;
      const [heading, paragraph, link, label] = ["h2", "p", ".ca_button", ".ca_button span"].map((selector) =>
        root.querySelector(selector),
      );
      const rating = root.querySelector(".ca_rating");
      heading.textContent = title;
      paragraph.textContent = text;
      label.textContent = button;
      return [
        linesOf(label) > 1 && "the button wraps",
        bottomOf(paragraph) > topOf(link) && "the text reaches the button",
        bottomOf(heading) > topOf(paragraph) && "the title reaches the text",
        topOf(heading) < topOf(root.parentElement) && "the title sticks out at the top",
        bottomOf(rating ?? link) > bottomOf(root.parentElement) + ROUNDING && "the card sticks out at the bottom",
        bottomOf(rating ?? link) >= lowestEnd && "the card is behind the ad",
        rating &&
          rightOf(rating.querySelector("a + a")) > leftOf(rating.querySelector("button")) &&
          "the rating links reach the cross",
      ].filter(Boolean);
    },
    { ...words, lowestEnd: lowest },
  );

const isOffCentre = (card) =>
  card.evaluate((root) => {
    const ROUNDING = 1;
    if (root.matches(".ca_postgame--stacked")) return false;
    const [board, title, text] = [".ca_position", "h2", "p"].map((selector) =>
      root.querySelector(selector).getBoundingClientRect(),
    );
    const [above, below] = [title.top - board.top, board.bottom - text.bottom];
    const isTallerThanTheBoard = above + below < 0;
    return !isTallerThanTheBoard && Math.abs(above - below) > ROUNDING;
  });

async function findCardProblems(panel, cards, { lowest = Infinity } = {}) {
  const card = panel.locator(".ca_postgame");
  const problems = [];
  for (const words of cards) {
    const overflow = await findOverflow(card, words, lowest);
    if (await isOffCentre(card)) overflow.push("the title and text aren't centred beside the board");
    const misplaced = await findMisplacedText(panel, { mayWrap: true });
    problems.push(...[...overflow, ...misplaced].map((problem) => `${words.title} | ${words.text}: ${problem}`));
  }
  return problems;
}

const findTitlesUnderTheCross = (floating, cards) =>
  floating.evaluate(
    (card, titles) => {
      const heading = card.querySelector("h2");
      const cross = card.querySelector(".ca_chesscom__card-close svg").getBoundingClientRect();
      return titles.filter((title) => {
        heading.textContent = title;
        const range = document.createRange();
        range.selectNodeContents(heading);
        return Array.from(range.getClientRects()).some(
          ({ right, top }) => right > cross.left - 8 && top < cross.bottom,
        );
      });
    },
    cards.map(({ title }) => title),
  );

async function withAndWithoutRating(panel, check) {
  const rating = panel.locator(".ca_rating");
  await expect(rating).toBeVisible();
  await check("with the rating links");
  await rating.getByRole("button").click();
  await expect(rating).toHaveCount(0);
  await check("without the rating links");
}

async function showLichessCard({ page, serviceWorker }, words) {
  await setLichessAccessToken(serviceWorker);
  await answerAnalysisWith(serviceWorker, { ...ENGINE_CARDS[0], words });
  await openLichessGame(page, ANY_GAME);
  await widenText(page, "lichess");
  const panel = page.locator(".ca_lichess");
  await expect(panel.locator(".ca_score")).toBeVisible();
  await setRatingRequest(serviceWorker, { games: 5 });
  await finishLichessGame(page, ANY_GAME);
  await expect(panel.locator(".ca_postgame").getByRole("heading")).toHaveText(words.title);
  return panel;
}

for (const extensionLanguage of LANGUAGES) {
  test.describe(`the longest cards after a game in ${extensionLanguage}`, () => {
    test.use({ extensionLanguage });
    const cards = readJson("data", "card-texts", `${extensionLanguage}.json`);

    test.beforeEach(async ({ page, api, serviceWorker }) => {
      await answerAnalysisWith(serviceWorker, null);
      api.userAnalytics = {
        status: 200,
        body: describeOpponent(OPPONENTS["far below their peak and on tilt"]),
      };
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    test("fit on Lichess", async ({ page, serviceWorker }) => {
      for (const alike of Map.groupBy(cards, ({ stacked }) => stacked).values()) {
        const panel = await showLichessCard({ page, serviceWorker }, alike[0]);
        await withAndWithoutRating(panel, async (variant) => {
          for (const width of LICHESS_COLUMN_WIDTHS) {
            await setColumnWidthAndSettle(page, width);
            expect.soft(await findCardProblems(panel, alike), `${variant} at ${width}px`).toEqual([]);
          }
        });
      }
    });

    test("fit on Lichess's analysis page", async ({ page, serviceWorker }) => {
      await setLichessAccessToken(serviceWorker);
      for (const alike of Map.groupBy(cards, ({ stacked }) => stacked).values()) {
        await setRatingRequest(serviceWorker, { games: 5 });
        await answerAnalysisWith(serviceWorker, { ...ENGINE_CARDS[0], words: alike[0] });
        await openFinishedLichessGame(page, ANY_GAME);
        await widenText(page, "lichess");
        const panel = page.locator(".ca_lichess--finished");
        await expect(panel.getByRole("heading")).toHaveText(alike[0].title);
        await withAndWithoutRating(panel, async (variant) => {
          for (const width of LICHESS_COLUMN_WIDTHS) {
            await setColumnWidthAndSettle(page, width);
            expect.soft(await findCardProblems(panel, alike), `${variant} at ${width}px`).toEqual([]);
          }
        });
      }
    });

    test("fit the narrowest Lichess column with any headline", async ({ page, serviceWorker }) => {
      const longest = cards.reduce((a, b) => (b.text.length > a.text.length ? b : a));
      const panel = await showLichessCard({ page, serviceWorker }, longest);
      await setColumnWidthAndSettle(page, LICHESS_COLUMN_WIDTHS[0]);

      const withHeadlines = HEADLINES[extensionLanguage].map((title) => ({ ...longest, title }));
      await withAndWithoutRating(panel, async (variant) =>
        expect.soft(await findCardProblems(panel, withHeadlines), variant).toEqual([]),
      );
    });

    test("fit beside the board in a wide Lichess column with any headline", async ({ page, serviceWorker }) => {
      const byLength = cards.toSorted((a, b) => b.text.length - a.text.length);
      const withHeadlines = HEADLINES[extensionLanguage].map((title) => {
        const { text, button } = byLength.find((words) => fitsBesideTheBoard({ ...words, title }, extensionLanguage));
        return { title, text, button };
      });
      const panel = await showLichessCard({ page, serviceWorker }, withHeadlines[0]);

      await withAndWithoutRating(panel, async (variant) => {
        for (const width of LICHESS_WIDE_COLUMNS) {
          await setColumnWidthAndSettle(page, width);
          await expect(panel.locator(".ca_postgame--stacked")).toHaveCount(0);
          expect.soft(await findCardProblems(panel, withHeadlines), `${variant} at ${width}px`).toEqual([]);
        }
      });
    });

    test("fit on Chess.com, above its ad", async ({ page, serviceWorker }) => {
      await answerAnalysisWith(serviceWorker, { ...ENGINE_CARDS[0], words: cards[0] });
      await page.goto(CHESSCOM_GAME_URL);
      await widenText(page, "chesscom");
      const panel = page.locator(".ca_chesscom");
      await expect(panel.locator(".ca_score")).toBeVisible();
      await setRatingRequest(serviceWorker, { games: 5 });
      await finishChesscomGame(page, ANY_GAME);
      const review = panel.locator(".ca_chesscom__postgame");
      await expect(review.getByRole("heading")).toHaveText(cards[0].title);

      await withAndWithoutRating(review, async (variant) =>
        expect.soft(await findCardProblems(review, cards, { lowest: TOP_OF_CHESSCOMS_AD }), variant).toEqual([]),
      );
    });

    test("fit beside a closed panel on Chess.com, clear of the cross", async ({ page, serviceWorker }) => {
      await serviceWorker.evaluate(() => chrome.storage.local.set({ chesscomPanelOpen: false }));
      await answerAnalysisWith(serviceWorker, { ...ENGINE_CARDS[0], words: cards[0] });
      await page.goto(CHESSCOM_GAME_URL);
      await widenText(page, "chesscom");
      await setRatingRequest(serviceWorker, { games: 5 });
      await finishChesscomGame(page, ANY_GAME);
      const floating = page.locator(".ca_chesscom__floating-card");
      await expect(floating.getByRole("heading")).toHaveText(cards[0].title);

      await expect(floating.getByRole("button")).toHaveCount(1);
      for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 650 });
        expect.soft(await findCardProblems(floating, cards), `at ${width}px`).toEqual([]);
        expect.soft(await findTitlesUnderTheCross(floating, cards), `at ${width}px`).toEqual([]);
      }
    });

    test("fit on Chess.com while Stockfish reads the game, without moving the button", async ({
      page,
      serviceWorker,
    }) => {
      const tellProgress = await holdAnalysis(serviceWorker);
      await page.goto(CHESSCOM_GAME_URL);
      await widenText(page, "chesscom");
      const panel = page.locator(".ca_chesscom");
      await expect(panel.locator(".ca_score")).toBeVisible();
      await finishChesscomGame(page, ANY_GAME);
      const button = panel.locator(".ca_postgame__blank-button");
      const bar = panel.locator(".ca_postgame__progress");
      const before = [await button.boundingBox(), await bar.boundingBox()];

      for (const progress of READING_STEPS) {
        await tellProgress(progress);
        await expect(panel.locator(".ca_postgame__looked")).toContainText(hundredthsOfAMillion(progress.looked));
        expect([await button.boundingBox(), await bar.boundingBox()]).toEqual(before);
        expect(await isOffCentre(panel.locator(".ca_postgame"))).toBe(false);
        await expectTextToFit(panel.locator(".ca_postgame"));
      }
    });

    test("fit on Lichess while Stockfish reads the game", async ({ page, serviceWorker }) => {
      const starting = readMessages(extensionLanguage).postgameStarting.message;
      await setLichessAccessToken(serviceWorker);
      const tellProgress = await holdAnalysis(serviceWorker);
      await openLichessGame(page, ANY_GAME);
      await widenText(page, "lichess");
      await finishLichessGame(page, ANY_GAME);
      const panel = page.locator(".ca_lichess");
      const outline = panel.locator(".ca_postgame--outline");
      await expect(outline).toBeVisible();
      const barTops = {};

      for (const progress of READING_STEPS) {
        await tellProgress(progress);
        await expect(outline.locator(".ca_postgame__step")).not.toHaveText(starting);
        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidthAndSettle(page, width);
          await test.step(`${JSON.stringify(progress)} at ${width}px`, async () => {
            await expectTextToFit(panel, { mayWrap: true });
            expect(await isOffCentre(outline)).toBe(false);
            if (width >= NARROWEST_COMMON_COLUMN) await expectTextToFit(outline.locator("p"));
            const { y } = await outline.locator(".ca_postgame__progress").boundingBox();
            expect(y).toEqual((barTops[width] ??= y));
          });
        }
      }
    });
  });

  test.describe(`the longest phrases in ${extensionLanguage}`, () => {
    test.use({ extensionLanguage });
    const longOpeningName = LONG_OPENING_LABELS[extensionLanguage];

    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    for (const [description, opponent] of Object.entries(OPPONENTS)) {
      test(`stay on one line on Lichess for an opponent ${description}`, async ({ page, api, serviceWorker }) => {
        api.userAnalytics = { status: 200, body: describeOpponent(opponent) };
        await setLichessAccessToken(serviceWorker);
        await openLichessGame(page, { side: "white" });
        await widenText(page, "lichess");
        const panel = page.locator(".ca_lichess");
        await expect(panel.locator(".ca_score")).toBeVisible();

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidthAndSettle(page, width);
          if (width >= LICHESS_COLUMN_WITH_EVERY_NUMBER) expect(await countFacts(panel)).toEqual(5);
          for (const tab of await panel.getByRole("tab").all()) {
            await tab.click();
            await test.step(`${await tab.textContent()} at ${width}px`, () =>
              expectTextToFit(panel, { longOpeningName }));
          }
        }
      });

      test(`stay on one line on Chess.com for an opponent ${description}`, async ({ page, api }) => {
        api.userAnalytics = { status: 200, body: describeOpponent(opponent) };
        await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", giveOpponentBlack);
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
      await openLichessGame(page, { side: "white" });
      await widenText(page, "lichess");
      const panel = page.locator(".ca_lichess");
      await expect(panel.getByRole("status")).toBeVisible();

      for (const width of LICHESS_COLUMN_WIDTHS) {
        await setColumnWidthAndSettle(page, width);
        for (const tab of await panel.getByRole("tab").all()) {
          await tab.click();
          await test.step(`${await tab.textContent()} at ${width}px`, () => expectTextToFit(panel));
        }
      }
    });

    test("stay on one line on Chess.com while loading", async ({ page, api }) => {
      api.hold();
      await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", giveOpponentBlack);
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
          await setColumnWidthAndSettle(page, width);
          await test.step(`${width}px`, () => expectTextToFit(panel, { mayWrap: true, longOpeningName }));
        }
      });
    }
  });
}

async function holdAnalysis(serviceWorker) {
  await serviceWorker.evaluate(() => {
    chrome.runtime.sendMessage = ({ payload: { page } }) => {
      self.tellProgress = (progress) =>
        chrome.tabs.sendMessage(
          page.tabId,
          { action: "POSTGAME_PROGRESS", ...progress },
          { documentId: page.documentId },
        );
      return new Promise(() => {});
    };
  });
  return async (progress) => {
    await expect.poll(() => serviceWorker.evaluate(() => typeof self.tellProgress)).toEqual("function");
    await serviceWorker.evaluate((sent) => self.tellProgress(sent), progress);
  };
}
