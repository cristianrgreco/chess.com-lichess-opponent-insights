import {
  answerLichessSignIn,
  CHESSCOM_GAME_URL,
  expect,
  LICHESS_GAME_URL,
  routeModifiedPage,
  setLichessAccessToken,
  test,
} from "./fixtures.js";
import { findMisplacedText } from "./text-fit.js";

const LONG_OPENING_NAME = "Nimzo Indian Defense Reshevsky Variation";
const LONG_OPENING_LABEL = "Nimzo Indian";
const LICHESS_COLUMN_WIDTHS = [218, 274, 307, 340];
const WIDER_FONT = "letter-spacing: 0.5px";

const createOpening = (name, { win = 0, draw = 0, lose = 0 }) => ({
  name,
  insights: { totals: { win, draw, lose }, accuracy: 100 },
});
const otherOpenings = (totals) =>
  Array.from({ length: 15 }, (_, i) => createOpening(`Opening ${String.fromCharCode(65 + i)}`, totals));
const ends = (way) => ({ mateRate: 0, resignRate: 0, outOfTimeRate: 0, ...way });
const thinks = (start, taken) => [
  Array.from({ length: 64 }, (_, i) => [start * (1 - i / 64), taken]),
  Array.from({ length: 64 }, (_, i) => [start * (1 - i / 64), taken]),
];

const OPPONENTS = {
  "far below their peak and on tilt": {
    openings: [createOpening(LONG_OPENING_NAME, { win: 10, draw: 2, lose: 2 }), ...otherOpenings({ lose: 2 })],
    lose: ends({ outOfTimeRate: 1 }),
    moveTimes: thinks(5400, 125),
    performance: { currentRating: 1843, highestRating: 3187, currentLosingStreak: 12, tilt: true },
  },
  "close to their peak and winning": {
    openings: [createOpening(LONG_OPENING_NAME, { draw: 2, lose: 20 }), ...otherOpenings({ win: 2 })],
    lose: ends({ resignRate: 1 }),
    moveTimes: thinks(600, 8.8),
    performance: { currentRating: 2888, highestRating: 2987, currentWinningStreak: 12 },
  },
  "at their peak after losing once": {
    openings: [createOpening(LONG_OPENING_NAME, { win: 11, draw: 2, lose: 11 }), ...otherOpenings({ win: 1, lose: 1 })],
    lose: ends({ mateRate: 1 }),
    moveTimes: thinks(180, 2.5),
    performance: { currentRating: 2987, highestRating: 2987, currentLosingStreak: 1 },
  },
  "without a rating after winning once": {
    openings: [createOpening(LONG_OPENING_NAME, { draw: 20, lose: 14 }), ...otherOpenings({ win: 1, lose: 1 })],
    lose: ends(),
    moveTimes: [],
    performance: { currentRating: null, highestRating: null, currentWinningStreak: 1 },
  },
  "without a rating after losing twice": {
    openings: [createOpening(LONG_OPENING_NAME, { win: 30, draw: 1, lose: 3 }), ...otherOpenings({ win: 1, lose: 1 })],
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

const asBlack = (html) => html.replace("player white", "player black");
const setColumnWidth = (page, width) =>
  page.locator(".round__side").evaluate((column, pixels) => (column.style.width = `${pixels}px`), width);

async function expectTextToFit(panel, options) {
  const fit = () => findMisplacedText(panel, { longOpeningName: LONG_OPENING_LABEL, ...options });
  await expect.poll(fit).toEqual([]);
}

for (const extensionLanguage of ["en", "ru"]) {
  test.describe(`the longest phrases in ${extensionLanguage}`, () => {
    test.use({ extensionLanguage });

    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    for (const [description, opponent] of Object.entries(OPPONENTS)) {
      test(`stay on one line on Lichess for an opponent ${description}`, async ({ page, api, serviceWorker }) => {
        api.userAnalytics = { status: 200, body: createAnalytics(opponent) };
        await setLichessAccessToken(serviceWorker);
        await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
          asBlack(html).replace("width: 340px", `width: 340px; ${WIDER_FONT}`),
        );
        await page.goto(LICHESS_GAME_URL);
        const panel = page.locator(".ca_lichess");
        await expect(panel.locator(".ca_score")).toBeVisible();

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          for (const tab of await panel.getByRole("tab").all()) {
            await tab.click();
            await test.step(`${await tab.textContent()} at ${width}px`, () => expectTextToFit(panel));
          }
        }
      });

      test(`stay on one line on Chess.com for an opponent ${description}`, async ({ page, api }) => {
        api.userAnalytics = { status: 200, body: createAnalytics(opponent) };
        await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
          html.replace("clock-white", "clock-black").replace("<body>", `<body style="${WIDER_FONT}">`),
        );
        await page.goto(CHESSCOM_GAME_URL);
        const panel = page.locator(".ca_chesscom");
        await expect(panel.locator(".ca_score")).toBeVisible();

        for (const height of [720, 1000]) {
          await page.setViewportSize({ width: 1280, height });
          await test.step(`${height}px tall`, () => expectTextToFit(panel));
        }
      });
    }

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
        await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
          html.replace("width: 340px", `width: 340px; ${WIDER_FONT}`),
        );
        const panel = page.locator(".ca_lichess");
        if (state !== "expired") await page.goto(LICHESS_GAME_URL);
        await arrange({ panel, serviceWorker });
        if (state === "expired") await page.goto(LICHESS_GAME_URL);
        await expect(panel.locator(".ca_sign_in")).toBeVisible();

        for (const width of LICHESS_COLUMN_WIDTHS) {
          await setColumnWidth(page, width);
          await test.step(`${width}px`, () => expectTextToFit(panel, { mayWrap: true }));
        }
      });
    }
  });
}
