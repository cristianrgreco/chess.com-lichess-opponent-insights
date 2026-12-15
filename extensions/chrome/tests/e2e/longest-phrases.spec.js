import { CHESSCOM_GAME_URL, expect, LICHESS_GAME_URL, routeModifiedPage, test } from "./fixtures.js";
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
    performance: { currentRating: 1843, highestRating: 3187 },
    streak: -30,
  },
  "close to their peak and winning": {
    openings: [createOpening(LONG_OPENING_NAME, { draw: 4, lose: 20 }), ...otherOpenings(22, { win: 1 })],
    lose: ends({ resignRate: 1 }),
    moveTimes: thinks(600, 8.8),
    performance: { currentRating: 2888, highestRating: 2987 },
    streak: 22,
  },
  "at their peak after losing once": {
    openings: [
      createOpening(LONG_OPENING_NAME, { win: 11, draw: 8, lose: 11 }),
      ...otherOpenings(15, { win: 1, lose: 1 }),
    ],
    lose: ends({ mateRate: 1 }),
    moveTimes: thinks(180, 2.5),
    performance: { currentRating: 2987, highestRating: 2987 },
    streak: -1,
  },
  "without a rating after winning once": {
    openings: [createOpening(LONG_OPENING_NAME, { draw: 20, lose: 14 }), ...otherOpenings(15, { win: 1, lose: 1 })],
    lose: ends(),
    moveTimes: [],
    performance: { currentRating: null, highestRating: null },
    streak: 1,
  },
  "without a rating after losing twice": {
    openings: [createOpening(LONG_OPENING_NAME, { win: 32, draw: 1, lose: 1 }), ...otherOpenings(15, { lose: 1 })],
    lose: ends(),
    moveTimes: thinks(60, 0.5),
    performance: { currentRating: null, highestRating: null },
    streak: -2,
  },
};

function resultsWithStreak(openings, streak) {
  const totals = { win: 0, draw: 0, lose: 0 };
  for (const { insights } of openings) {
    for (const result of Object.keys(totals)) totals[result] += insights.totals[result];
  }
  const latest = streak > 0 ? "win" : "lose";
  totals[latest] -= Math.abs(streak);
  const ender = ["draw", "win", "lose"].find((result) => result !== latest && totals[result] > 0);
  if (ender) totals[ender]--;
  return [
    ...Array(Math.abs(streak)).fill(latest),
    ...(ender ? [ender] : []),
    ...Object.entries(totals).flatMap(([result, count]) => Array(count).fill(result)),
  ];
}

function createAnalytics({ openings, lose, moveTimes, performance, streak }) {
  return {
    games: { stats: { win: lose, lose }, openings, moveTimes, results: resultsWithStreak(openings, streak) },
    performance: { totalNumberOfGames: 1000, totalNumberOfDisconnects: 125, ...performance },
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

for (const extensionLanguage of ["en", "ru"]) {
  test.describe(`the longest phrases in ${extensionLanguage}`, () => {
    test.use({ extensionLanguage });
    const longOpeningName = LONG_OPENING_LABELS[extensionLanguage];

    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
    });

    for (const [description, opponent] of Object.entries(OPPONENTS)) {
      test(`stay on one line on Lichess for an opponent ${description}`, async ({ page, api }) => {
        api.userAnalytics = { status: 200, body: createAnalytics(opponent) };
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
  });
}
