import { Chess } from "chess.js";
import { adviceOf, storyAdviceOf } from "@/game/advice.js";
import { LANGUAGES } from "@/text/index.js";
import { analyseRecorded, recordedGames } from "../../../insights/tests/support/recorded-analysis.js";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const FREE_ROOK = "r3k3/8/8/8/8/8/8/R3K3 w - - 0 1";
const NO_MOVES = "7k/5Q2/8/8/8/8/8/K7 b - - 0 1";
const TOO_FEW_PIECES = "7k/8/8/8/8/8/8/K7 b - - 0 1";

const adviceFor = (reason, { fen = START, next = START } = {}) =>
  adviceOf({ positions: [fen, next] }, { ply: 0, reason });

test.each([
  [{ kind: "losesMaterial", reply: "Qxa1" }, "theirForcing"],
  [{ kind: "losesMaterial", reply: "Bg4+" }, "theirForcing"],
  [{ kind: "allowsSacrifice", reply: "Bg3+", isDiscovery: true }, "theirDiscovery"],
  [{ kind: "missesMaterial", best: "Nxe5" }, "yourForcing"],
  [{ kind: "missesMaterial", best: "Nd6+" }, "yourForcing"],
  [{ kind: "missesMaterial", best: "Bb5+", isDiscovery: true }, "yourDiscovery"],
  [{ kind: "allowsMate", moves: 1, reply: "Qxf7#" }, "checks"],
  [{ kind: "allowsMate", moves: 3, reply: "Qxf2+" }, "king"],
  [{ kind: "allowsMate", moves: 7, reply: "Rh1" }, "kingSafety"],
  [{ kind: "missesMate", moves: 3, best: "Re8+" }, "mate"],
  [{ kind: "missesMate", moves: 11, best: "Kb6" }, null],
  [{ kind: "better", best: "Kb6", reply: "Kc8" }, null],
])("the advice after %j is about the move that mattered: %s", (reason, advice) => {
  expect(adviceFor(reason)).toEqual(advice);
});

test("only talks about attacks when the quiet move attacks something new", () => {
  const next = "r1bqkbnr/pppp1pp1/2n4p/6NQ/3pP3/8/PPP2PPP/RNB1KB1R b KQkq - 1 5";
  const fen = "rn2kb1r/ppp1p3/4p3/3qP2p/3PN1p1/6P1/PP3P1P/R1BQR1K1 b kq - 0 15";
  const pawnEnding = "8/4kppp/1pBb4/p2Kp3/2P5/1P4P1/P6P/8 b - - 1 31";

  expect(adviceFor({ kind: "losesMaterial", reply: "g6" }, { next })).toEqual("theirAttacks");
  expect(adviceFor({ kind: "missesMaterial", best: "Nc6" }, { fen })).toEqual("yourAttacks");
  expect(adviceFor({ kind: "losesMaterial", reply: "f5" }, { next: pawnEnding })).toBeNull();
});

test("only calls a piece free when nothing can take back", () => {
  const take = (bestMoves) => ({ kind: "missesPiece", bestMoves });
  const guarded = "4k3/8/3p4/4n3/8/5N2/8/4K3 w - - 0 1";

  expect(adviceFor(take(["Rxa8+", "Kd7"]), { fen: FREE_ROOK })).toEqual("free");
  expect(adviceFor(take(["Nxe5", "dxe5"]), { fen: guarded })).toEqual("yourForcing");
});

test("only calls a piece free when the answer doesn't take something worth as much", () => {
  const take = (bestMoves) => ({ kind: "missesPiece", bestMoves });
  const queenHangs = "4k3/8/8/4n3/6b1/5N2/8/3QK3 w - - 0 1";
  const pawnHangs = "4k3/8/8/4n3/6b1/5N1P/8/4K3 w - - 0 1";

  expect(adviceFor(take(["Nxe5", "Bxd1"]), { fen: queenHangs })).toEqual("yourForcing");
  expect(adviceFor(take(["Nxe5", "Bxh3"]), { fen: pawnHangs })).toEqual("free");
});

test("only warns about stalemate when it was one", () => {
  expect(adviceFor({ kind: "stalemate" }, { next: NO_MOVES })).toEqual("stalemate");
  expect(adviceFor({ kind: "stalemate" }, { next: TOO_FEW_PIECES })).toBeNull();
});

test("only says that the position was lost when it was", () => {
  const story = { kind: "savedByClock" };

  expect(storyAdviceOf({ story, chances: [50, 10] })).toEqual("theirClock");
  expect(storyAdviceOf({ story, chances: [50, 57] })).toEqual("theirClockLevel");
  expect(storyAdviceOf({ story: { kind: "thrownAway" }, chances: [50, 57] })).toBeNull();
});

const isCheck = (san) => /[+#]$/.test(san);
const isForcing = (san) => isCheck(san) || san.includes("x");
const isTakenBack = (fen, san) => {
  const chess = new Chess(fen);
  const { to } = chess.move(san);
  return chess.moves({ verbose: true }).some((move) => move.to === to);
};
const CLAIMS = {
  danger: ({ reply }) => reply.includes("x"),
  threat: ({ reply, threat }) => reply === threat,
  free: ({ best }, fen) => best.includes("x") && !isTakenBack(fen, best),
  fork: ({ targets }) => targets.length === 2,
  escape: ({ reply }) => !isForcing(reply),
  checks: ({ reply }) => reply.endsWith("#"),
  king: ({ reply }) => isCheck(reply),
  kingSafety: ({ reply }) => !isCheck(reply),
  mate: ({ best }) => isCheck(best),
  yourForcing: ({ best }) => isForcing(best),
  theirForcing: ({ reply }) => isForcing(reply),
  yourAttacks: ({ best }) => !isForcing(best),
  theirAttacks: ({ reply }) => !isForcing(reply),
  yourDiscovery: ({ isDiscovery }) => isDiscovery,
  theirDiscovery: ({ isDiscovery }) => isDiscovery,
  stalemate: ({ reply }) => reply === null,
};

test("every piece of advice fits its move in the recorded games, in both languages", async () => {
  const analysed = await Promise.all(recordedGames().map(({ id }) => analyseRecorded(id)));
  const given = new Set();
  for (const { game, analysis } of analysed) {
    for (const moment of analysis.moments.filter(({ mine }) => mine)) {
      const advice = adviceOf(game, moment);
      if (!advice) continue;
      given.add(advice);
      expect(CLAIMS[advice](moment.reason, game.positions[moment.ply]), `${game.id} ${moment.ply} ${advice}`).toBe(
        true,
      );
    }
  }

  expect(given).toContain("yourDiscovery");
  expect(given).toContain("theirDiscovery");
  for (const { messages } of Object.values(LANGUAGES)) {
    expect(Object.keys(CLAIMS).filter((advice) => !messages[`next_${advice}`])).toEqual([]);
  }
}, 60_000);
