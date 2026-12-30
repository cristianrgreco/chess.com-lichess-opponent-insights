import { Chess } from "chess.js";
import { chooseMove, luckOf } from "@/library/opponent.js";
import { chanceWhenOver, countDecided, endOf, goalOf, isGoodEnd, opponentRating } from "@/library/play-out.js";
import { isReachable } from "@/library/reachable.js";
import { sortOut } from "@/hooks/useReachable.js";
import { fenOf } from "./support/fen-of.js";

const START = new Chess().fen();
const MATED = "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
const STALEMATE = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";

describe("the goal", () => {
  test.each([
    ["opening", 50, "opening", 45, 8],
    ["opening", 97, "opening", 75, 8],
    ["middlegame", 46, "level", 40, 10],
    ["middlegame", 59, "level", 50, 10],
    ["middlegame", 72, "stay", 65, 10],
    ["endgame", 50, "hold", 35, 15],
    ["endgame", 70, "win", 95, Infinity],
  ])("in the %s from %i%% is %s, at %i%%", (part, before, name, chance, moves) => {
    expect(goalOf({ part, before })).toEqual({ name, chance, moves });
  });

  test("never asks for more than the player had, unless it's to win", () => {
    for (let before = 45; before <= 100; before++) {
      for (const part of ["opening", "middlegame"]) {
        expect(goalOf({ part, before }).chance).toBeLessThanOrEqual(before - 5);
      }
    }
  });
});

test("the computer is a little stronger than the player, and gets stronger with each win", () => {
  expect([0, 1, 2].map((wins) => opponentRating("lichess", 1376, wins))).toEqual([1450, 1550, 1650]);
  expect([400, 2900].map((rating) => opponentRating("lichess", rating))).toEqual([450, 2300]);
  expect([400, 2900].map((rating) => opponentRating("chesscom", rating))).toEqual([450, 2100]);
  expect(["lichess", "chesscom"].map((site) => opponentRating(site, 100))).toEqual([400, 200]);
});

describe("the end", () => {
  const goal = goalOf({ part: "middlegame", before: 72 });
  const at = (change) => ({
    fen: START,
    path: [],
    ply: 20,
    wonFor: 0,
    lostFor: 0,
    moves: 10,
    chance: 70,
    ...change,
  });

  test.each([
    ["the goal was reached", {}, "reached"],
    ["the chances shown are the goal's", { chance: 64.7 }, "reached"],
    ["the chances fell below it", { chance: 64.4 }, "missed"],
    ["there are moves left", { moves: 9 }, null],
    ["it's the computer's turn", { ply: 21 }, null],
    ["the computer has nothing left to play for", { moves: 6, wonFor: 5 }, "resigned"],
    ["the player has nothing left to play for", { moves: 6, lostFor: 3 }, "missed"],
    ["the player is mated", { fen: MATED, moves: 4 }, "missed"],
    ["the computer is mated", { fen: MATED, ply: 21, moves: 4 }, "mate"],
    ["it's a draw that the player was ahead in", { fen: STALEMATE, moves: 4 }, "drawn"],
  ])("when %s", (_, change, end) => {
    expect(endOf(at(change), "white", goal)).toEqual(end);
  });

  test("is good after a draw only when the goal was no higher", () => {
    const drawn = (part, before) => isGoodEnd(endOf(at({ fen: STALEMATE }), "white", goalOf({ part, before })));
    expect([drawn("endgame", 90), drawn("middlegame", 72)]).toEqual([false, false]);
    expect([drawn("endgame", 50), drawn("middlegame", 50), drawn("opening", 50)]).toEqual([true, true, true]);
  });

  test("is a draw when the same position comes up for the third time, whatever the move counters say", () => {
    const place = START.split(" ").slice(0, 4).join(" ");
    const path = [`${place} 7 9`, STALEMATE, `${place} 11 14`].map((fen) => ({ fen, uci: "a1a2" }));
    const win = goalOf({ part: "endgame", before: 90 });
    expect(endOf(at({ path: path.slice(1) }), "white", win)).toBeNull();
    expect(endOf(at({ path }), "white", win)).toEqual("drawn");
    expect(chanceWhenOver(new Chess(START), path)).toEqual(50);
  });

  test("only comes once a game has stayed decided", () => {
    const after = (chances) => chances.reduce(countDecided, { wonFor: 0, lostFor: 0 });
    expect(after([96, 97, 80, 99])).toEqual({ wonFor: 1, lostFor: 0 });
    expect(after([5, 3, 9])).toEqual({ wonFor: 0, lostFor: 3 });
  });
});

describe("the computer's moves", () => {
  const candidates = [80, 60, 0, -150, -500].map((cp, i) => ({ cp, mate: null, pv: [`move${i}`] }));
  const LUCK = Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000);
  const bestShare = (part, rating, site = "lichess") =>
    LUCK.filter((luck) => chooseMove(candidates, { part, site, rating, luck }) === candidates[0]).length / LUCK.length;

  test("are the best ones more often, the higher its rating", () => {
    for (const part of ["opening", "middlegame", "endgame"]) {
      const shares = [800, 1200, 1600, 2000].map((rating) => bestShare(part, rating));
      expect(shares).toEqual(shares.toSorted((a, b) => a - b));
      expect(shares[0]).toBeGreaterThan(0.1);
      expect(shares.at(-1)).toBeLessThan(0.95);
    }
  });

  test("are those of a higher Lichess rating on Chess.com, whose players are stronger", () => {
    expect(bestShare("endgame", 1300, "chesscom")).toEqual(bestShare("endgame", 1500, "lichess"));
  });

  test("are the same for the same try, and spread out over others", () => {
    expect(luckOf("a", 0, 12)).toEqual(luckOf("a", 0, 12));
    const lucks = Array.from({ length: 1000 }, (_, i) => luckOf("chesscom/1/white/20", 0, i));
    const [low, high] = [lucks.filter((luck) => luck < 0.25).length, lucks.filter((luck) => luck >= 0.75).length];
    for (const count of [low, high]) expect(Math.abs(count - 250)).toBeLessThan(60);
  });
});

describe("before a position is offered, Stockfish", () => {
  const position = (part, before) => ({
    game: { side: "white", positions: [START] },
    ply: 0,
    before,
    key: "chesscom/1/white/0",
    goal: goalOf({ part, before }),
  });
  const playing = (chanceAt) => {
    let count = 0;
    return {
      evaluate: vi.fn(async (asked) => {
        const fen = fenOf(asked);
        const moves = new Chess(fen).moves({ verbose: true });
        const move = moves[Number(fen.split(" ")[5]) % moves.length];
        const cp = chanceAt(count++);
        return { cp: fen.split(" ")[1] === "w" ? cp : -cp, mate: null, pv: [move.lan] };
      }),
    };
  };

  test("plays both sides until the goal is reached", async () => {
    const engine = playing(() => 60);

    expect(await isReachable(position("opening", 55), engine)).toBe(true);
    expect(engine.evaluate).toHaveBeenCalledTimes(17);
  });

  test("knows the moves so far, or it would repeat a position until it's a draw", async () => {
    const engine = playing(() => 60);
    await isReachable(position("opening", 55), engine);
    const [[first], [second], [third]] = engine.evaluate.mock.calls;
    expect(first).toEqual(START);
    expect(second.split(" moves ")).toEqual([START, expect.stringMatching(/^\w{4}$/)]);
    expect(third.split(" moves ")).toEqual([START, expect.stringMatching(/^\w{4} \w{4}$/)]);
    expect(third.startsWith(second)).toBe(true);
  });

  test("turns down one where even its own chances fall too far", async () => {
    expect(
      await isReachable(
        position("opening", 55),
        playing((asked) => 60 - 20 * asked),
      ),
    ).toBe(false);
  });

  test("turns down a won endgame that it can't win", async () => {
    expect(
      await isReachable(
        position("endgame", 75),
        playing(() => 300),
      ),
    ).toBe(false);
  });

  test("stops as soon as nothing is left to play for", async () => {
    const engine = playing(() => 900);
    expect(await isReachable(position("endgame", 90), engine)).toBe(true);
    expect(engine.evaluate).toHaveBeenCalledTimes(11);
  });
});

describe("the list of positions", () => {
  const candidates = Array.from({ length: 8 }, (_, i) => ({ key: `game${i}`, goal: { name: "stay", chance: 65 } }));
  const known = (verdicts) => new Map(verdicts.map((verdict, i) => [`game${i}/stay/65`, verdict]));
  const names = ({ offered, next }) => [offered.map(({ key }) => key), next?.key ?? null];

  test("only grows at its end, so that the one on the board stays", () => {
    const checked = known([true, false]).set("game5/stay/65", true);
    expect(names(sortOut(candidates, checked))).toEqual([["game0"], "game2"]);
  });

  test("stops at four, and at the end of the candidates", () => {
    expect(names(sortOut(candidates, known([true, true, false, true, true])))).toEqual([
      ["game0", "game1", "game3", "game4"],
      null,
    ]);
    expect(names(sortOut(candidates.slice(0, 2), known([false, true])))).toEqual([["game1"], null]);
  });
});
