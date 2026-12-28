import {
  createAnalytics,
  createAnalyticsWithoutGames,
  createOpening,
} from "../../../extensions/chrome/tests/analytics.js";
import { FINISHED_GAMES, finishedGame } from "../../../extensions/chrome/tests/finished-games.js";
import {
  answerLichessSignIn,
  CHESSCOM_GAME_URL,
  expect,
  loadedPanel,
  readJson,
  readPage,
  setLichessAccessToken,
  setRatingRequest,
  test as base,
} from "../../../extensions/chrome/tests/e2e/fixtures.js";
import {
  answerAnalysisWith,
  finishChesscomGame,
  finishLichessGame,
  openFinishedLichessGame,
  openLichessGame,
} from "../../../extensions/chrome/tests/e2e/games.js";
import { withCloseLook } from "./look-closely.mjs";

const COLUMN_WIDTHS = { lichess: 340, "lichess in a narrow column": 218 };
const LONG_OPENING = "Nimzo Indian Defense Reshevsky Variation";
const VARIATIONS = { "Accelerated Fianchetto Counterattack": 5, "Two Knights Defense": 4, "Neo-Classical": 3 };
const ends = (mateRate, resignRate, outOfTimeRate) => ({ mateRate, resignRate, outOfTimeRate });
const NO_ENDS = ends(null, null, null);
const [LONGEST_CARD] = readJson("data", "longest-engine-cards.json");

const OPPONENTS = {
  usual: null,
  "one game": createAnalytics({
    openings: [createOpening("Italian Game", { win: 1 })],
    win: ends(0, 1, 0),
    lose: NO_ENDS,
    accuracy: null,
    performance: { totalNumberOfGames: 1, totalNumberOfDisconnects: 0, currentWinningStreak: 1 },
  }),
  "no games": createAnalyticsWithoutGames(),
  "no ratings, no clock and no opening's name": createAnalytics({
    openings: [createOpening("Undefined", { win: 30, draw: 2, lose: 28 })],
    moveTimes: [],
    accuracy: null,
    puzzles: null,
    performance: { currentRating: null, highestRating: null, currentWinningStreak: null, currentLosingStreak: null },
  }),
  "only wins": createAnalytics({
    openings: [createOpening("Italian Game", { win: 64 })],
    lose: NO_ENDS,
    performance: { currentRating: 3212, highestRating: 3245, currentWinningStreak: 64 },
  }),
  "long names, big numbers and tilt": createAnalytics({
    openings: [
      createOpening(LONG_OPENING, { win: 10, draw: 2, lose: 2, variations: VARIATIONS }),
      createOpening("Queens Gambit Declined Queens Knight Variation", { win: 6, lose: 8, variations: VARIATIONS }),
      createOpening("Caro Kann Defense", { lose: 30 }),
    ],
    moveTimes: Array(3).fill(Array.from({ length: 64 }, (_, i) => [5400 * (1 - i / 64), 125])),
    lose: ends(0.2, 0.3, 0.44),
    accuracy: { average: 100, numberOfGames: 20 },
    puzzles: { value: 3187 },
    performance: {
      currentRating: 1843,
      highestRating: 3187,
      currentLosingStreak: 30,
      currentWinningStreak: 0,
      tilt: true,
    },
  }),
};

const test = withCloseLook(base).extend({
  extensionLanguage: async ({ look }, use) => use(look.language),
  extensionBuild: async ({ look }, use) => use(look.build),
  isLichess: async ({ look }, use) => use(look.place.startsWith("lichess")),
  site: async ({ isLichess }, use) => use(isLichess ? "lichess" : "chesscom"),
  panel: async ({ page, site }, use) => use(page.locator(`.ca_${site}`)),

  meet: async ({ page, api, serviceWorker, look, isLichess }, use) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await use(async (analytics, { game = {}, isSignedIn = true, code = 200 } = {}) => {
      const usual = () => readJson("data", `${isLichess ? "lichess" : "chesscom"}-analytics.json`);
      api.userAnalytics = { status: code, body: analytics ?? usual() };
      if (!isLichess) {
        const html = readPage("chesscom-game.html").replace('class="dark-mode"', `class="${look.theme}-mode"`);
        await page.route(CHESSCOM_GAME_URL, (route) => route.fulfill({ contentType: "text/html", body: html }));
        return page.goto(CHESSCOM_GAME_URL);
      }
      if (isSignedIn) await setLichessAccessToken(serviceWorker);
      return openLichessGame(page, { ...game, theme: look.theme, width: COLUMN_WIDTHS[look.place] });
    });
  },

  finish: async ({ page, isLichess }, use) =>
    use((game) => (isLichess ? finishLichessGame(page, game) : finishChesscomGame(page, game))),

  seeTabs: async ({ page, panel, see, isLichess }, use) =>
    use(async (name) => {
      if (!isLichess) return see(name, { target: panel });
      for (const [i, tab] of ["results", "openings", "endings", "clock"].entries()) {
        await page.getByRole("tab").nth(i).click();
        await see([name, tab].filter(Boolean).join(", "), { target: panel });
      }
    }),
});

for (const [name, analytics] of Object.entries(OPPONENTS)) {
  test(`Panel, ${name}`, async ({ page, meet, panel, site, seeTabs, isLichess }) => {
    await meet(analytics);
    await expect(loadedPanel(page, site)).toBeAttached();
    if (!isLichess && name === "no games") await panel.locator(".ca_chesscom__handle").click();
    await seeTabs();
  });
}

test("Panel, while it loads", async ({ page, api, meet, panel, seeTabs, isLichess }) => {
  api.hold();
  await meet(null);
  if (!isLichess) await panel.locator(".ca_chesscom__handle").click();
  await expect(page.locator(".ca_shine").first()).toBeVisible();
  await seeTabs();
});

test("Panel, when the games can't be loaded", async ({ meet, panel, see, isLichess }) => {
  await meet({}, { code: 502 });
  if (!isLichess) {
    await expect(panel.locator(".ca_chesscom__handle-alert")).toBeVisible();
    await see("closed", { target: panel.page() });
    await panel.locator(".ca_chesscom__handle").click();
  }
  await expect(panel.getByRole("alert")).toBeVisible();
  await see("open", { target: panel });
});

test("Panel, closed", async ({ page, meet, panel, see, isLichess }) => {
  test.skip(isLichess, "Only the panel on Chess.com closes");
  await meet(null);
  await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "true");
  await panel.locator(".ca_chesscom__handle").click();
  await see();
});

test("Signing in", async ({ meet, panel, see, isLichess, serviceWorker }) => {
  test.skip(!isLichess, "Only Lichess needs it");
  await meet(null, { isSignedIn: false });
  await expect(panel.getByRole("button")).toBeVisible();
  await see("asked", { target: panel });
  await answerLichessSignIn(serviceWorker, { approve: false });
  await panel.getByRole("button").click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await see("refused", { target: panel });
});

for (const kind of FINISHED_GAMES.map((game) => game.kind)) {
  test(`Card, ${kind}`, async ({ meet, finish, panel, see, serviceWorker }) => {
    const game = finishedGame(kind);
    await answerAnalysisWith(serviceWorker, null);
    await meet(null, { game });
    await finish(game);
    await expect(panel.locator(".ca_postgame").getByRole("link").first()).toBeVisible();
    await see("", { target: panel });
  });
}

test("Card, from Stockfish, with the rating links", async ({ meet, finish, panel, see, serviceWorker }) => {
  const game = finishedGame("whereTurned");
  await answerAnalysisWith(serviceWorker, LONGEST_CARD);
  await setRatingRequest(serviceWorker, { games: 5 });
  await meet(null, { game });
  await finish(game);
  await expect(panel.locator(".ca_rating")).toBeVisible();
  await see("", { target: panel });
});

test("Card, beside a closed panel", async ({ page, meet, finish, panel, see, isLichess, serviceWorker }) => {
  test.skip(isLichess, "Only the panel on Chess.com closes");
  await answerAnalysisWith(serviceWorker, LONGEST_CARD);
  await meet(null);
  await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "true");
  await panel.locator(".ca_chesscom__handle").click();
  await finish(finishedGame("whereTurned"));
  await expect(page.locator(".ca_chesscom__floating-card")).toBeVisible();
  await see();
});

test("Card, on the page of a finished game", async ({ page, see, look, isLichess, serviceWorker }) => {
  test.skip(!isLichess, "Chess.com shows its panel there");
  await setLichessAccessToken(serviceWorker);
  await answerAnalysisWith(serviceWorker, null);
  const game = { ...finishedGame("missedMate"), theme: look.theme, width: COLUMN_WIDTHS[look.place] };
  await openFinishedLichessGame(page, game);
  const card = page.locator(".ca_postgame");
  await expect(card.getByRole("link")).toBeVisible();
  await see("", { target: card });
});
