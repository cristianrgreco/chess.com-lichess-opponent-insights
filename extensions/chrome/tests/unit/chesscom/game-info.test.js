import { getChesscomGameInfo, isChesscomGamePage, isSameGameInfo } from "@/chesscom/game-info.js";
import { loadPage } from "../page-fixtures.js";

const OPPONENT_WITH_FLAG =
  /OpponentName<\/span>\s*<div class="cc-country-flag-component" data-user-block-part="flag"><\/div>/;

/** Gives the opponent a name, without the country flag that members' names come with. */
function withOpponentWithoutFlag(name) {
  return (html) => html.replace(OPPONENT_WITH_FLAG, `${name}</span>`);
}

test("recognises a game page from its path", () => {
  expect(isChesscomGamePage(new URL("https://www.chess.com/game/live/123"))).toBe(true);
  expect(isChesscomGamePage(new URL("https://www.chess.com/play/online"))).toBe(false);
});

test("reads the game being played", () => {
  expect(getChesscomGameInfo(loadPage("chesscom-game.html"))).toEqual({
    user: "MyUser",
    opponent: "OpponentName",
    opponentColour: "white",
    gameType: "blitz",
    opponentIsGuest: false,
  });
});

test("reads the opponent's colour from their clock", () => {
  const page = loadPage("chesscom-game.html", (html) => html.replace("clock-top clock-white", "clock-top clock-black"));

  expect(getChesscomGameInfo(page).opponentColour).toEqual("black");
});

test.each(["bullet", "rapid"])("supports %s games", (gameType) => {
  const page = loadPage("chesscom-game.html", (html) => html.replace("game-time-blitz", `game-time-${gameType}`));

  expect(getChesscomGameInfo(page).gameType).toEqual(gameType);
});

test("reads the game type from the icon font on older pages", () => {
  const page = loadPage("chesscom-game.html", (html) =>
    html.replace(/<span class="tabs-icon">.*?<\/span>/, '<span class="icon-font-chess rapid"></span>'),
  );

  expect(getChesscomGameInfo(page).gameType).toEqual("rapid");
});

test("recognises the opponent by their flag, whatever their name", () => {
  const page = loadPage("chesscom-game.html", (html) => html.replace(">OpponentName</span>", ">Opponent</span>"));

  expect(getChesscomGameInfo(page)).toMatchObject({ opponent: "Opponent", opponentIsGuest: false });
});

test("marks games against guests", () => {
  const page = loadPage("chesscom-game.html", withOpponentWithoutFlag("Guest1498091042"));

  expect(getChesscomGameInfo(page)).toMatchObject({ opponent: "Guest1498091042", opponentIsGuest: true });
});

// Chess.com's placeholder in English, Russian and Portuguese
test.each(["Opponent", "Противник", "Adversário"])(
  "returns null while Chess.com is looking for an opponent (%s)",
  (name) => {
    expect(getChesscomGameInfo(loadPage("chesscom-game.html", withOpponentWithoutFlag(name)))).toBeNull();
  },
);

test.each([
  ["the game type is unsupported", (html) => html.replace("game-time-blitz", "game-time-daily")],
  ["the game type is missing", (html) => html.replace(' data-glyph="game-time-blitz"', "")],
  ["the opponent is missing", (html) => html.replace(">OpponentName</span>", "></span>")],
  ["the clock is missing", (html) => html.replace('<div class="clock-component clock-top clock-white">5:00</div>', "")],
])("returns null when %s", (_, modify) => {
  expect(getChesscomGameInfo(loadPage("chesscom-game.html", modify))).toBeNull();
});

test("compares game info by value", () => {
  const gameInfo = { user: "a", opponent: "b", opponentColour: "white", gameType: "blitz" };

  expect(isSameGameInfo(gameInfo, { ...gameInfo })).toBe(true);
  expect(isSameGameInfo(gameInfo, { ...gameInfo, opponent: "c" })).toBe(false);
  expect(isSameGameInfo(null, gameInfo)).toBe(false);
});
