import {
  addressOf,
  card,
  expect,
  gameCalled,
  holdDownload,
  holdEngine,
  isExplained,
  playOn,
  showMoves,
  test as base,
} from "../../../site/tests/e2e/fixtures.js";
import {
  everythingRead,
  json,
  LISTED,
  rememberPlayer,
  rows,
  showChesscomGames,
  status,
} from "../../../site/tests/e2e/player-games.js";
import { createText } from "../../../site/src/text/index.js";
import { withCloseLook } from "./look-closely.mjs";

const LONG_NAME = "MAGNIFICENT_KNIGHT_WM_";
const MANY_GAMES = [...LISTED, "chesscom-061", "chesscom-000", "chesscom-033", "chesscom-062", "chesscom-010"];
const WHOLE = { isWholePage: true };
const NEVER = new Promise(() => {});
const LICHESS = "https://lichess.org/**";
const CHESSCOM = "https://api.chess.com/**";
const LICHESS_GAME = { id: "abcdefgh", variant: "standard", status: "mate", players: { white: {}, black: {} } };

const test = withCloseLook(base).extend({
  t: async ({ look }, use) => use(createText(look.language).t),

  press: async ({ page, t }, use) =>
    use((message, details) =>
      page
        .getByRole("button", { name: t(message, details), exact: true })
        .first()
        .click(),
    ),

  openGame: async ({ page }, use) =>
    use(async (id, options) => {
      await page.goto(addressOf(gameCalled(id), options));
      await isExplained(page);
      await expect(page.locator(".moments__note")).toHaveCount(0);
    }),

  openList: async ({ page }, use) =>
    use(async (ids = MANY_GAMES) => {
      await showChesscomGames(page, ids, { nameOf: (i) => (i % 2 === 0 ? `${LONG_NAME}${i}` : "x") });
      await rememberPlayer(page);
      await page.goto("/games");
      await everythingRead(page);
    }),
});

const answerWith = (page, address, body, code) => page.route(address, (route) => route.fulfill(json(body, code)));
const breakEngine = (page) =>
  page.route("**/engine/*.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "throw new Error('no engine')" }),
  );
const boardOf = (page) => page.locator(".game__position .board");

test("Home page, first visit", async ({ page, see }) => {
  await page.goto("/");
  await expect(page.locator(".example")).toHaveCount(3);
  await see("first screen");
  await see("whole page", WHOLE);
});

test("Home page, coming back", async ({ page, see, openList, press }) => {
  await openList();
  await page.goto("/");
  await expect(page.locator(".example__words").last()).toContainText(LONG_NAME);
  await see("whole page", WHOLE);
  await press("changePlayers");
  await see("changing the names");
});

test("About, privacy and an address that doesn't exist", async ({ page, see, press }) => {
  await page.goto("/about");
  await see("about", WHOLE);
  await page.goto("/privacy");
  await see("privacy", WHOLE);
  await press("dontCount");
  await press("forget");
  await see("asking before forgetting", WHOLE);
  await press("forgetAll");
  await see("forgotten", WHOLE);
  await page.goto("/nothing-here");
  await expect(page.locator("h1")).toBeVisible();
  await see("unknown address");
});

test("Games, while they load", async ({ page, see }) => {
  await page.route(CHESSCOM, () => NEVER);
  await rememberPlayer(page);
  await page.goto("/games");
  await expect(rows(page).first()).toBeVisible();
  await see();
});

test("Games, while Stockfish reads them", async ({ page, see }) => {
  await holdEngine(page);
  await showChesscomGames(page, MANY_GAMES);
  await rememberPlayer(page);
  await page.goto("/games");
  await expect(page.locator(".game-row__status--reading").first()).toBeVisible();
  await see("first screen");
  await see("whole page", WHOLE);
});

test("Games, when Stockfish can't be downloaded or started", async ({ page, see }) => {
  const download = await holdDownload(page);
  await showChesscomGames(page, MANY_GAMES);
  await rememberPlayer(page);
  await page.goto("/games");
  await expect(status(page)).toBeVisible();
  download.drop();
  await expect(status(page).getByRole("button")).toBeVisible();
  await see("not downloaded");
  await breakEngine(page);
  await page.reload();
  await expect(status(page)).toBeVisible();
  await see("not started");
});

test("Games", async ({ page, see, openList }) => {
  await openList();
  await see("first screen");
  await see("whole page", WHOLE);
  await page.locator(".pattern").first().click();
  await see("one mistake chosen");
  await page.locator(".pattern[aria-pressed='true']").click();
  await page.locator(".choices__option").nth(1).click();
  await see("lost games only");
  await page.goto("/games?pattern=resign&result=won&speed=rapid");
  await see("nothing matches");
});

test("Games, only one", async ({ see, openList }) => {
  await openList(["chesscom-031"]);
  await see();
});

test("Games, none", async ({ page, see, t }) => {
  await showChesscomGames(page, []);
  await rememberPlayer(page);
  await page.goto("/games");
  await expect(page.getByText(t("noGames"))).toBeVisible();
  await see();
});

for (const [name, code] of Object.entries({ "not found": 404, "too many requests": 429, "no answer": 503 })) {
  test(`Games, ${name}`, async ({ page, see }) => {
    await Promise.all([CHESSCOM, LICHESS].map((address) => answerWith(page, address, "", code)));
    await rememberPlayer(page, { chesscom: `${LONG_NAME}2008`, lichess: LONG_NAME });
    await page.goto("/games");
    await expect(page.locator(".notice")).toHaveCount(2);
    await see();
  });

  test(`A game, ${name}`, async ({ page, see }) => {
    await answerWith(page, LICHESS, "", code);
    await page.goto("/lichess/abcdefgh?side=white");
    await expect(page.locator(".message")).toBeVisible();
    await see();
  });
}

for (const [name, game] of Object.entries({
  "not finished": { ...LICHESS_GAME, status: "started", moves: "e4" },
  "other rules": { ...LICHESS_GAME, variant: "chess960", moves: "e4" },
})) {
  test(`A game, ${name}`, async ({ page, see }) => {
    await answerWith(page, LICHESS, game);
    await page.goto("/lichess/abcdefgh?side=white");
    await expect(page.locator(".message")).toBeVisible();
    await see();
  });
}

test("A game, while it's fetched, downloaded and read", async ({ page, see, t }) => {
  await page.route(LICHESS, () => NEVER);
  await page.goto("/lichess/abcdefgh?side=black");
  await expect(page.locator(".reading__step")).toBeVisible();
  await see("fetched");
  const download = await holdDownload(page);
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(page.getByText(t("downloading"))).toBeVisible();
  await see("downloaded");
  await holdEngine(page);
  download.release();
  await page.reload();
  await expect(page.getByText(t("readingMove", { move: 1, total: 20 }))).toBeVisible();
  await see("read");
  await page.goto(addressOf(gameCalled("chesscom-033")));
  await expect(page.getByText(t("readingMove", { move: 1, total: 18 }))).toBeVisible();
  await see("read, with Black");
});

test("A game, when Stockfish can't start", async ({ page, see }) => {
  await breakEngine(page);
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(page.locator(".message")).toBeVisible();
  await see();
});

for (const [name, id] of Object.entries({
  "lost with White": "chesscom-031",
  "lost with Black": "chesscom-033",
  "won with White": "chesscom-037",
  "won with Black": "chesscom-010",
  "drawn with White": "chesscom-062",
  "drawn with Black": "lichess-149",
  "lost on time with White": "chesscom-047",
  "lost on time with Black": "lichess-113",
  "a beginner's game": "chesscom-003",
  "without a turning point": "lichess-130",
  "a long game": "chesscom-080",
})) {
  test(`A game, ${name}`, async ({ page, see, openGame }) => {
    await openGame(id);
    await see("first screen");
    await showMoves(page);
    await see("whole page", WHOLE);
  });
}

test("A game, every button on its card", async ({ page, see, openGame, press }) => {
  await openGame("chesscom-031");
  await press("showBetter");
  await see("the better move");
  await card(page).locator(".button--back").click();
  await page.locator("button.moment").last().click();
  await see("another key move");
});

test("A game, trying a move", async ({ page, see, openGame, press }) => {
  await openGame("chesscom-031");
  await press("tryYourself");
  await see("your turn");
  await playOn(boardOf(page))("a4", "b3");
  await expect(card(page).locator(".sign")).toBeVisible();
  await see("a move tried");
});

test("A game, trying any move", async ({ page, see, openGame }) => {
  await openGame("chesscom-031");
  await page.locator(".steps__button").first().click();
  await playOn(boardOf(page))("e2", "e4");
  await expect(card(page).locator(".card--waiting")).toHaveCount(0);
  await expect(card(page).locator(".button--back")).toBeVisible();
  await see("what a move does");
});

test("A game, trying a move with Black", async ({ page, see, openGame, press }) => {
  await openGame("chesscom-033");
  await press("tryYourself");
  await playOn(boardOf(page))("h5", "f4");
  await expect(card(page).locator(".sign")).toBeVisible();
  await see("a move tried");
});

test("A game, opened from the card", async ({ page, see }) => {
  await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
  await expect(page.locator(".moments")).toBeVisible();
  await see();
});

test("A game, was this useful", async ({ page, see, openGame, press, t }) => {
  await openGame("chesscom-031");
  await press("feedbackNo");
  const form = page.locator(".feedback--details");
  await form.scrollIntoViewIfNeeded();
  await see("the form");
  await form.getByRole("checkbox").nth(1).check();
  await press("feedbackSend");
  await expect(page.getByText(t("feedbackThanksNo"))).toBeVisible();
  await see("answered");
});

test("Replaying mistakes", async ({ page, see, press, t }) => {
  await showChesscomGames(page, ["chesscom-031", "chesscom-014", "chesscom-003"]);
  await rememberPlayer(page);
  await page.goto("/practice");
  await expect(boardOf(page)).toBeVisible();
  await see("looking for positions");
  await expect(page.getByRole("button", { name: t("showMe") })).toBeVisible();
  await see("your turn");
  await press("showMe");
  await see("shown");
  await press("practiceSkip");
  await see("your turn, with Black");
  for (let left = 2; left > 0; left--) await press("practiceSkip");
  await expect(page.locator("a.game-row").first()).toBeVisible();
  await see("after the last one", WHOLE);
});

test("Replaying mistakes, without any", async ({ page, see }) => {
  await showChesscomGames(page, ["chesscom-010"]);
  await rememberPlayer(page);
  await page.goto("/practice");
  await expect(page.locator(".message")).toBeVisible();
  await see();
});
