import "../../page-board.js";
import { identifyFinishedGame, readFinishedChesscomGame } from "@/chesscom/finished-game.js";
import { setBoard, THREE_MINUTES } from "../../e2e/chesscom-board.js";
import { finishedGame, readChesscomClocks, toChesscomBoard, writeChesscomModal } from "../../finished-games.js";

const game = finishedGame("heldUntil");
const NOW = new Date(2026, 11, 28, 18, 30).getTime();
const TODAY = "2026.12.28";
const isOver = () => identifyFinishedGame(document) !== null;
const read = () => readFinishedChesscomGame(document, { id: "123456789", game: identifyFinishedGame(document) });

const showClocks = ({ white, black }) => {
  document.querySelectorAll(".clock-component").forEach((clock) => clock.remove());
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="clock-component clock-white">${white}</div><div class="clock-component clock-black">${black}</div>`,
  );
};

function finish(finished = game, { modal = true, ...board } = {}) {
  setBoard({ ...toChesscomBoard(finished), ...board });
  showClocks(readChesscomClocks(finished));
  if (modal) document.body.insertAdjacentHTML("beforeend", writeChesscomModal(finished));
}

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: NOW }));
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

test.each(["heldUntil", "theyMissedPiece", "closeLoss", "missedMate"])("reads a finished game (%s)", (kind) => {
  const { side, result, ending, ratings, timeControl, moves, clocks } = finishedGame(kind);
  finish(finishedGame(kind));

  const { clocks: times, finalClock, ...finished } = read();

  expect(finished).toEqual({
    site: "chesscom",
    id: "123456789",
    side,
    result,
    ending,
    players: {
      you: { name: "MyUser", rating: ratings.you },
      opponent: { name: "OpponentName", rating: ratings.opponent },
    },
    moves: moves.split(" "),
    timeControl,
    playedAt: NOW,
  });
  expect(times).toEqual(clocks.map((clock) => Math.round(clock * 10) / 10));
  expect(Math.abs(clocks.at(-2) - finalClock)).toBeLessThan(1);
});

test.each(["*", undefined, "?"])("never reads the moves of a game without a result (%s)", (result) => {
  finish(game, { result: result ?? "*" });
  const board = document.querySelector("wc-chess-board").game;
  board.getResult = () => result;
  board.getLine = vi.fn();

  expect([isOver(), read()]).toEqual([false, null]);
  expect(board.getLine).not.toHaveBeenCalled();
});

describe("a daily game", () => {
  test("isn't over when the player tries out moves on the board that end in checkmate", () => {
    finish(game, { timeControl: null });

    expect([isOver(), read()]).toEqual([false, null]);
  });

  test("is over once Chess.com gives it an end date, and has no clocks", () => {
    finish(game, { timeControl: null, headers: { EndDate: "2026.12.27" }, line: [{ san: "e4" }] });

    const finished = read();

    expect(finished).toMatchObject({ moves: ["e4"], finalClock: null, players: { you: { rating: null } } });
    expect(finished).not.toHaveProperty("clocks");
  });
});

describe("when it ended", () => {
  const endOf = (headers) => {
    finish(game, { headers });
    return read().playedAt;
  };

  test("is now for a game that was just played, which has no time yet, also just after midnight", () => {
    expect(endOf({ Date: TODAY })).toEqual(NOW);

    const afterMidnight = new Date(2026, 11, 29, 0, 0, 1).getTime();
    vi.setSystemTime(afterMidnight);
    expect(endOf({ Date: TODAY })).toEqual(afterMidnight);
  });

  test.each([
    [{ Date: "2026.12.28", EndTime: "3:12:44 GMT+0000" }, "2026-12-28T03:12:44Z"],
    [{ Date: "2015.06.29", EndTime: "20:11:08 GMT+0000" }, "2015-06-29T20:11:08Z"],
  ])("comes from Chess.com's headers for a game that's opened again (%j)", (headers, expected) => {
    expect(endOf(headers)).toEqual(Date.parse(expected));
  });

  test.each([
    [{ Date: undefined }],
    [{ Date: "2026.12.26" }],
    [{ Date: "2026.12.28", EndTime: "03:12:44" }],
    [{ Date: "2026.12.28", EndTime: "soon" }],
    [{ Date: undefined, EndTime: "3:12:44 GMT+0000" }],
  ])("isn't guessed when the headers don't say (%j)", (headers) => {
    expect(endOf(headers)).toBeNull();
  });
});

test.each([{ variant: "chess960" }, { headers: { FEN: "8/8/8/8/8/8/8/8 w - - 0 1" } }])(
  "doesn't read a game that started from another position (%j)",
  (board) => {
    finish(game, board);

    expect(read()).toBeNull();
  },
);

test("counts a move that has no time as an instant one", () => {
  const line = [{ san: "e4" }, { san: "e5", time: 1750 }, { san: "Nf3", time: 1700 }, { san: "Nc6" }];
  finish(game, { line, timeControl: THREE_MINUTES });

  expect(read().clocks).toEqual([180, 175, 170, 175]);
});

describe("how it ended", () => {
  const loser = finishedGame("closeLoss");
  const withoutMate = { ...loser, moves: loser.moves.replaceAll("#", "") };
  const [sideToMove, other] = withoutMate.moves.split(" ").length % 2 ? ["black", "white"] : ["white", "black"];
  const endWithClock = (text) => {
    finish(withoutMate, { modal: false });
    showClocks({ [sideToMove]: text, [other]: "0:30" });
    return read();
  };

  test.each([
    ["timeout", "time"],
    ["checkmate", "checkmate"],
    ["resignation", "resignation"],
    ["move-rule", "other"],
  ])("comes from Chess.com's window, in any language (%s)", (reason, ending) => {
    finish();
    document.querySelector(".game-over-modal-subtitle-text").href = `https://www.chess.com/article#${reason}`;

    expect(read()).toMatchObject({ ending });
  });

  test("comes from the last move or the clock when the window is closed", () => {
    expect(endWithClock("0:00.0")).toMatchObject({ ending: "time", finalClock: 0 });
    expect(endWithClock("0:01.2")).toMatchObject({ ending: "resignation", finalClock: 1.2 });

    finish({ ...withoutMate, moves: `${withoutMate.moves}#` }, { modal: false });
    expect(read()).toMatchObject({ ending: "checkmate" });
  });

  test("isn't guessed when Chess.com has gone back to the first move, with full clocks", () => {
    expect(endWithClock("10:00")).toMatchObject({ result: "lost", ending: "other", finalClock: null });
  });
});

describe("whose game it was", () => {
  test("is yours whichever way the board is turned, and in any case", () => {
    finish();
    const finished = read();

    finish(game, { isFlipped: game.side !== "black", username: "myuser" });

    expect(finished.players.you.name).toEqual("MyUser");
    expect(read()).toEqual(finished);
  });

  test.each(["Stranger", null])("isn't yours when you're signed in as %s", (username) => {
    finish(game, { username });

    expect([isOver(), read()]).toEqual([true, null]);
  });

  test("isn't read once the board shows another game", () => {
    finish();
    const followed = { id: "123456789", game: identifyFinishedGame(document) };

    finish(finishedGame("closeWin"));

    expect(readFinishedChesscomGame(document, followed)).toBeNull();
  });
});
