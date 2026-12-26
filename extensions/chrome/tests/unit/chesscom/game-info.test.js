import { getChesscomGameInfo, hasGameInfoChanged, isChesscomGamePage } from "@/chesscom/game-info.js";
import { loadPage } from "../page-fixtures.js";

const GAME_ADDRESS = new URL("https://www.chess.com/game/live/123");
const OPPONENT_WITH_FLAG =
  /OpponentName<\/span>\s*<div class="cc-country-flag-component" data-user-block-part="flag"><\/div>/;

function withOpponentWithoutFlag(name) {
  return (html) => html.replace(OPPONENT_WITH_FLAG, `${name}</span>`);
}

test("recognises a game page from its path", () => {
  expect(isChesscomGamePage(new URL("https://www.chess.com/game/live/123"))).toBe(true);
  expect(isChesscomGamePage(new URL("https://www.chess.com/game/123"))).toBe(true);
  expect(isChesscomGamePage(new URL("https://www.chess.com/live/game/123"))).toBe(true);
  expect(isChesscomGamePage(new URL("https://www.chess.com/play/online"))).toBe(false);
});

test.each(["/game/computer/123", "/play/computer", "/play/computer/grook"])(
  "doesn't look up a bot, whose address is all that gives it away (%s)",
  (path) => {
    const page = loadPage("chesscom-game.html", (html) => html.replace(">OpponentName</span>", ">Grook</span>"));

    expect(getChesscomGameInfo(page, new URL(path, GAME_ADDRESS))).toMatchObject({
      opponent: "Grook",
      canLookUpOpponent: false,
    });
  },
);

test.each(["/play/online/new", "/play/arena/123", "/home"])("doesn't read names away from a game (%s)", (path) => {
  expect(getChesscomGameInfo(loadPage("chesscom-game.html"), new URL(path, GAME_ADDRESS))).toBeNull();
});

test("reads the game being played", () => {
  expect(getChesscomGameInfo(loadPage("chesscom-game.html"), GAME_ADDRESS)).toEqual({
    user: "MyUser",
    opponent: "OpponentName",
    opponentColour: "white",
    gameType: "blitz",
    canLookUpOpponent: true,
  });
});

test("reads the opponent's colour from their clock", () => {
  const page = loadPage("chesscom-game.html", (html) => html.replace("clock-top clock-white", "clock-top clock-black"));

  expect(getChesscomGameInfo(page, GAME_ADDRESS).opponentColour).toEqual("black");
});

const turnedBoard = () =>
  loadPage("chesscom-game.html", (html) =>
    html
      .replace("clock-top clock-white", "clock-top clock-black")
      .replace("clock-bottom clock-black", "clock-bottom clock-white")
      .replace(">OpponentName<", ">SwappedName<")
      .replace(">MyUser<", ">OpponentName<")
      .replace(">SwappedName<", ">MyUser<"),
  );

test.each(["MyUser", "myuser"])(
  "finds the opponent by the player's name when the board is turned round (%s)",
  (name) => {
    expect(getChesscomGameInfo(turnedBoard(), GAME_ADDRESS, name)).toEqual(
      getChesscomGameInfo(loadPage("chesscom-game.html"), GAME_ADDRESS, name),
    );
  },
);

test.each([null, "Stranger"])("takes the player at the top in a game between others (%s)", (name) => {
  expect(getChesscomGameInfo(turnedBoard(), GAME_ADDRESS, name)).toMatchObject({
    opponent: "MyUser",
    opponentColour: "black",
  });
});

test.each(["bullet", "rapid"])("supports %s games", (gameType) => {
  const page = loadPage("chesscom-game.html", (html) => html.replace("game-time-blitz", `game-time-${gameType}`));

  expect(getChesscomGameInfo(page, GAME_ADDRESS).gameType).toEqual(gameType);
});

test("reads the game type from the icon font on older pages", () => {
  const page = loadPage("chesscom-game.html", (html) =>
    html.replace(/<span class="tabs-icon">.*?<\/span>/, '<span class="icon-font-chess rapid"></span>'),
  );

  expect(getChesscomGameInfo(page, GAME_ADDRESS).gameType).toEqual("rapid");
});

test("recognises the opponent by their flag, whatever their name", () => {
  const page = loadPage("chesscom-game.html", (html) => html.replace(">OpponentName</span>", ">Opponent</span>"));

  expect(getChesscomGameInfo(page, GAME_ADDRESS)).toMatchObject({ opponent: "Opponent", canLookUpOpponent: true });
});

test("doesn't look up guests", () => {
  const page = loadPage("chesscom-game.html", withOpponentWithoutFlag("Guest1498091042"));

  expect(getChesscomGameInfo(page, GAME_ADDRESS)).toMatchObject({
    opponent: "Guest1498091042",
    canLookUpOpponent: false,
  });
});

test.each(["Gotham Chess", "Coach Levy", "Ẩn danh 2"])(
  "doesn't look up an opponent whose name can't be a username (%s)",
  (name) => {
    const page = loadPage("chesscom-game.html", (html) => html.replace(">OpponentName</span>", `>${name}</span>`));

    expect(getChesscomGameInfo(page, GAME_ADDRESS)).toMatchObject({ opponent: name, canLookUpOpponent: false });
  },
);

test.each(["Opponent", "Противник", "Adversário"])(
  "returns null while Chess.com is looking for an opponent (%s)",
  (name) => {
    expect(getChesscomGameInfo(loadPage("chesscom-game.html", withOpponentWithoutFlag(name)), GAME_ADDRESS)).toBeNull();
  },
);

test.each([
  ["the game type is unsupported", (html) => html.replace("game-time-blitz", "game-time-daily")],
  ["the game type is missing", (html) => html.replace(' data-glyph="game-time-blitz"', "")],
  ["the opponent is missing", (html) => html.replace(">OpponentName</span>", "></span>")],
  [
    "the names are about to be replaced",
    (html) => html.replace("player-playerContent", "player-playerContent v-leave-from v-leave-active"),
  ],
  ["the clock is missing", (html) => html.replace('<div class="clock-component clock-top clock-white">5:00</div>', "")],
])("returns null when %s", (_, modify) => {
  expect(getChesscomGameInfo(loadPage("chesscom-game.html", modify), GAME_ADDRESS)).toBeNull();
});

describe("noticing that the game has changed", () => {
  const gameInfo = {
    user: "a",
    opponent: "b",
    opponentColour: "white",
    gameType: "blitz",
    canLookUpOpponent: true,
  };

  test("compares game info by value", () => {
    expect(hasGameInfoChanged(gameInfo, { ...gameInfo })).toBe(false);
    expect(hasGameInfoChanged(gameInfo, { ...gameInfo, opponent: "c" })).toBe(true);
    expect(hasGameInfoChanged(null, gameInfo)).toBe(true);
  });

  test("ignores the player's own name, which can arrive after the opponent's", () => {
    expect(hasGameInfoChanged(gameInfo, { ...gameInfo, user: "c" })).toBe(false);
  });

  test("lets an opponent turn out to be a bot, but not the other way round", () => {
    const bot = { ...gameInfo, canLookUpOpponent: false };

    expect(hasGameInfoChanged(gameInfo, bot)).toBe(true);
    expect(hasGameInfoChanged(bot, gameInfo)).toBe(false);
  });
});
