import { createGame } from "../src/game.js";
import { findFact, findHook } from "../src/hook.js";
import { readGames, toGame } from "./support/games.js";
import { checkHook } from "./support/truth.js";

const games = readGames().map(toGame);
const hooks = games.map((game) => ({ game, hook: findHook(game) })).filter(({ hook }) => hook);
const playGame = (moves, details = {}) =>
  createGame({ site: "lichess", id: "test", side: "white", result: "won", ending: "resignation", moves, ...details });

test("only says what's true on the board", () => {
  expect(hooks.flatMap(({ game, hook }) => checkHook(game, hook))).toEqual([]);
});

test("finds something specific in at least half of the games", () => {
  const questions = hooks.filter(({ hook }) => hook.strength === 0);

  expect(questions.length / hooks.length).toBeLessThanOrEqual(0.5);
});

test("has nothing to say about a very short game", () => {
  expect(findHook(playGame(["e4", "e5", "Nf3", "Nc6"]))).toBeNull();
});

test("spots a mate that you missed, without giving it away", () => {
  const moves = ["e4", "e5", "Bc4", "Nc6", "Qh5", "a6", "Nf3", "h6", "O-O", "g6"];

  expect(findHook(playGame(moves))).toEqual({
    kind: "missedMate",
    strength: 99,
    ply: 6,
    number: 4,
    played: "Nf3",
  });
});

test("spots a queen that they could have taken", () => {
  const moves = ["e4", "d5", "Qg4", "e6", "Qg3", "Nf6", "e5", "Ne4", "Qf4", "Nc6"];

  expect(findHook(playGame(moves))).toMatchObject({
    kind: "theyMissedPiece",
    ply: 3,
    piece: "q",
    by: "b",
    arrow: "c8g4",
    played: "e6",
  });
});

test("works without clocks", () => {
  for (const { clocks, ...data } of readGames().slice(0, 40)) {
    expect(clocks).toBeDefined();
    const game = toGame(data);
    const hook = findHook(game);
    if (hook) expect(checkHook(game, hook)).toEqual([]);
  }
});

test("doesn't measure thinking time against a clock that started at nothing", () => {
  const game = createGame({
    site: "lichess",
    id: "test",
    side: "white",
    result: "lost",
    ending: "resignation",
    players: { you: { name: "You", rating: 1500 }, opponent: { name: "Them", rating: 1500 } },
    timeControl: { initial: 0, increment: 1 },
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Na5", "d3"],
    clocks: [3, 3, 3, 3, 2, 3, 20, 3, 3, 3, 3],
  });

  expect(["resignedWithTime", "hugeThink", "longThink"]).not.toContain(findHook(game).kind);
});

test.each([
  [90, "third"],
  [134, "third"],
  [135, "half"],
  [164, "half"],
  [165, "overHalf"],
])("a think of %i seconds from a clock of 300 is said to be %s of it", (seconds, share) => {
  const moves = ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Na5", "d3", "h6"];
  const clocks = moves.map((_, ply) => (ply < 4 ? 300 : ply % 2 === 0 ? 300 - seconds : 295));
  const game = createGame({
    site: "chesscom",
    id: "test",
    side: "white",
    result: "lost",
    ending: "checkmate",
    timeControl: { initial: 300, increment: 0 },
    moves,
    clocks,
  });

  expect(findHook(game)).toMatchObject({ kind: "hugeThink", seconds, share });
});

test("only states facts when there's no engine to check them", () => {
  const facts = games.map((game) => ({ game, hook: findFact(game) })).filter(({ hook }) => hook);

  expect(facts.length).toEqual(hooks.length);
  expect(facts.filter(({ hook }) => /MissedPiece|missedPiece/.test(hook.kind))).toEqual([]);
  expect(facts.flatMap(({ game, hook }) => checkHook(game, hook))).toEqual([]);
}, 20_000);
