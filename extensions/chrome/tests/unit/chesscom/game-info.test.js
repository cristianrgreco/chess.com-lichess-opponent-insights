import "@/chesscom/page-board.iife.js";
import { getChesscomGameInfo, isSameGameInfo } from "@/chesscom/game-info.js";
import { setBoard, TEN_MINUTES } from "../../e2e/chesscom-board.js";

const NOBODY = { opponent: null, opponentColour: null, gameType: null };
const USUAL_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const read = (pathname = "/game/live/123") => getChesscomGameInfo(document, { pathname });

afterEach(() => document.body.replaceChildren());

test.each(["/game/live/123", "/game/123", "/live/game/123"])("reads the game being played at %s", (path) => {
  setBoard();

  expect(read(path)).toEqual({ opponent: "OpponentName", opponentColour: "white", gameType: "blitz" });
});

test.each(["/play/online", "/play/online/new", "/play/arena/123", "/home"])(
  "reads nothing away from a game (%s)",
  (path) => {
    setBoard();

    expect(read(path)).toBeNull();
  },
);

test("reads nothing before the board is ready, or while Chess.com looks for an opponent", () => {
  expect(read()).toBeNull();
  document.body.append(document.createElement("wc-chess-board"));
  expect(read()).toBeNull();
  setBoard({ white: "?", black: "?", timeControl: null });
  expect(read()).toBeNull();
});

test.each([
  ["bullet", { baseTime: 120_000, increment: 1000 }],
  ["blitz", { baseTime: 180_000, increment: 2000 }],
  ["rapid", TEN_MINUTES],
])("reads the speed of %s games", (gameType, timeControl) => {
  setBoard({ timeControl });

  expect(read()).toMatchObject({ gameType });
});

test.each(["MyUser", "myuser"])(
  "finds the opponent whichever way the board is turned, when signed in as %s",
  (username) => {
    for (const isFlipped of [true, false]) {
      setBoard({ username, isFlipped });
      expect(read()).toMatchObject({ opponent: "OpponentName", opponentColour: "white" });

      setBoard({ username, isFlipped, white: "MyUser", black: "OpponentName" });
      expect(read()).toMatchObject({ opponent: "OpponentName", opponentColour: "black" });
    }
  },
);

test.each([
  ["signed out", null],
  ["watching other players", "Stranger"],
])("reads the player at the top when %s", (_, username) => {
  setBoard({ username, isFlipped: false });
  expect(read()).toMatchObject({ opponent: "MyUser", opponentColour: "black" });

  setBoard({ username, isFlipped: true });
  expect(read()).toMatchObject({ opponent: "OpponentName", opponentColour: "white" });
});

test.each([
  ["a guest", { white: "Guest1498091042" }],
  ["someone whose name can't be a username", { white: "Gotham Chess" }],
  ["the opponent in a daily game, which Chess.com's board calls blitz", { timeControl: null }],
  ["the opponent in a variant", { variant: "chess960" }],
  ["the opponent in odds chess", { headers: { FEN: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/R2QKB1R w KQkq - 0 1" } }],
])("doesn't look up %s", (_, board) => {
  setBoard(board);

  expect(read()).toEqual(NOBODY);
});

test("looks up the opponent in a game that names the usual starting position", () => {
  setBoard({ headers: { FEN: USUAL_START } });

  expect(read()).toMatchObject({ opponent: "OpponentName" });
});

test.each(["/game/computer/123", "/play/computer", "/play/computer/grook"])(
  "doesn't look up a bot, whose name can also be a player's (%s)",
  (path) => {
    setBoard({ white: "Grook" });

    expect(read(path)).toEqual(NOBODY);
  },
);

test("takes only what it needs from the page, and leaves nothing behind", () => {
  const answers = [];
  setBoard({ headers: { Termination: "unterminated" }, line: [{ san: "e4", time: 1799 }] });
  document.addEventListener("ca-read-board", () => answers.push(document.documentElement.dataset.caBoard), {
    once: true,
  });

  read();

  expect(Object.keys(JSON.parse(answers[0]))).toEqual([
    "username",
    "white",
    "black",
    "isFlipped",
    "gameType",
    "finished",
  ]);
  expect({ ...document.documentElement.dataset }).toEqual({});
});

test("compares game info by value", () => {
  const gameInfo = { opponent: "b", opponentColour: "white", gameType: "blitz" };

  expect(isSameGameInfo(null, gameInfo)).toBe(false);
  expect(isSameGameInfo(gameInfo, { ...gameInfo })).toBe(true);
  for (const key of Object.keys(gameInfo)) {
    expect(isSameGameInfo(gameInfo, { ...gameInfo, [key]: "other" })).toBe(false);
  }
});
