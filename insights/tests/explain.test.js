import { analyseGame } from "../src/analysis.js";
import { explainMissedWin, explainMove } from "../src/explain.js";
import { createGame } from "../src/game.js";
import { findTemptingCapture } from "../src/missed.js";

const BEFORE_THE_SACRIFICE = "r1bqk1nr/pppnppbp/3p2p1/8/2BPP3/5N2/PPP2PPP/RNBQK2R w KQkq - 2 5";
const AFTER_CASTLING = "r1bqk1nr/pppnppbp/3p2p1/8/2BPP3/5N2/PPP2PPP/RNBQ1RK1 b kq - 3 5";
const WINS_THE_QUEEN = "c4f7 e8f7 f3g5 f7e8 g5e6 d7b6 e6d8 e8d8 e1g1 g8f6 b1c3 c8g4".split(" ");
const evaluation = (cp, pv) => ({ cp, mate: null, pv });

const explain = (bestLine) =>
  explainMove({
    fen: BEFORE_THE_SACRIFICE,
    san: "O-O",
    before: evaluation(600, bestLine),
    after: evaluation(-50, ["e7e6", "b1c3", "g8e7", "c1g5"]),
  });

test("says what a sacrifice wins back, and when", () => {
  expect(explain(WINS_THE_QUEEN)).toMatchObject({
    kind: "missesSacrifice",
    given: "b",
    piece: "q",
    within: 7,
    best: "Bxf7+",
  });
});

test("doesn't call it a sacrifice until something bigger comes back", () => {
  expect(explain(WINS_THE_QUEEN.slice(0, 6)).kind).not.toEqual("missesSacrifice");
  expect(explain(["c4f7", "e8f8", ...WINS_THE_QUEEN.slice(2)]).kind).not.toEqual("missesSacrifice");
});

test("knows when a move allowed one", () => {
  const reason = explainMove({
    fen: BEFORE_THE_SACRIFICE.replace(" w ", " b ").replace("5N2", "5N1P").replace("PPP2PPP", "PPP2PP1"),
    san: "a6",
    before: evaluation(-50, ["e7e6", "b1c3", "g8e7", "c1g5"]),
    after: evaluation(600, WINS_THE_QUEEN),
  });

  expect(reason).toMatchObject({ kind: "allowsSacrifice", given: "b", piece: "q", within: 7, reply: "Bxf7+" });
});

test("finds the capture that looks good at first sight", () => {
  const loosePawn = "3r1rk1/p4ppp/2p5/4p3/2Q1P3/8/Pq3PPP/3R2K1 w - - 0 24";

  expect(findTemptingCapture(loosePawn)).toMatchObject({ san: "Qxc6", uci: "c4c6" });
  expect(findTemptingCapture(AFTER_CASTLING)).toBeNull();
});

const QUEENS_FACE_EACH_OTHER = "r1b1kb1r/pp2pppp/5n2/3p4/3q1B2/1P1B4/P1P2PPP/RN1QK2R w KQkq - 0 9";
const UNCOVERS_THE_QUEEN = "d3b5 c8d7 b5d7 f6d7 d1d4 e7e6 e1d1 f7f6".split(" ");
const TAKES_THE_ROOK = "d4a1 e1g1 c8d7 f1e1 a1d4 f4e5 d4c5 b1c3".split(" ");
const missedTheQueen = {
  fen: QUEENS_FACE_EACH_OTHER,
  san: "Bg3",
  before: evaluation(630, UNCOVERS_THE_QUEEN),
  after: evaluation(530, TAKES_THE_ROOK),
};

test("knows when a move that lost something also missed a bigger win", () => {
  expect(explainMove(missedTheQueen)).toMatchObject({ kind: "pieceLeft", piece: "r", isDiscovery: false });
  expect(explainMissedWin(missedTheQueen)).toMatchObject({
    kind: "missesMaterial",
    best: "Bb5+",
    gain: [{ piece: "q", count: 1 }],
    isDiscovery: true,
  });
});

test("only looks for a missed win that's worth more than what was lost", () => {
  const winsOnlyAPawn = evaluation(120, "d3h7 h8h7 e1g1 d4a1 c2c3 a1a2 b1d2 a2b2".split(" "));

  expect(explainMissedWin({ ...missedTheQueen, before: winsOnlyAPawn })).toBeNull();
  expect(explainMissedWin({ ...missedTheQueen, after: evaluation(20, ["e7e5", "f4e5", "d4e5", "d1e2"]) })).toBeNull();
});

const BEFORE_THE_QUEENS_MEET =
  "d2d4 g8f6 c1f4 c7c5 e2e3 d8b6 b2b3 c5d4 e3d4 d7d5 f1d3 b8c6 g1f3 c6d4 f3d4 b6d4 f4g3 d4a1";

async function explainTurn({ otherwise }) {
  const game = createGame({
    side: "white",
    result: "lost",
    ending: "resignation",
    players: { you: { rating: 1500 }, opponent: { rating: 1500 } },
    moves: BEFORE_THE_QUEENS_MEET.split(" "),
  });
  const known = new Map(game.positions.map((fen) => [fen, evaluation(0, [])]));
  known.set(game.positions[16], missedTheQueen.before);
  known.set(game.positions[17], missedTheQueen.after);
  known.set(game.positions[18], evaluation(-530, ["e1g1"]));
  const engine = { evaluate: async (fen) => known.get(fen) ?? evaluation(-otherwise, []) };
  const { moments } = await analyseGame(game, engine);
  return moments.find(({ isTurn }) => isTurn);
}

test("tells whichever cost you more: the win that you missed, or what your move lost", async () => {
  expect(await explainTurn({ otherwise: -250 })).toMatchObject({ ply: 16, reason: { kind: "missesMaterial" } });
  expect(await explainTurn({ otherwise: 500 })).toMatchObject({ ply: 16, reason: { kind: "pieceLeft" } });
});

test("doesn't say that a piece has no safe square when it's only traded, or when it's a check", () => {
  const pinnedButDefended = {
    fen: "rn2k1nr/pbppq1pp/1p6/3P1p2/1b2P3/2NB4/PP3PPP/R1BQK1NR w KQkq - 1 8",
    san: "Qh5+",
    before: evaluation(-60, "g1e2 f5e4 d3c2 g8f6 e1g1 b8a6".split(" ")),
    after: evaluation(90, "g7g6 h5d1 b4c3 b2c3 b7d5 g1h3 f5e4 c1g5".split(" ")),
  };
  const checkFirst = {
    fen: "r2qk2r/ppp2ppp/2bbpn2/4Q1N1/4P3/2N5/PPP3PP/R1B1KB1R w KQkq - 3 10",
    san: "Qd4",
    before: evaluation(230, "e5a5 d8e7 a2a3 h7h6 g5f3".split(" ")),
    after: evaluation(500, "d6g3 h2g3 d8d4 c1d2 e8c8 e1c1 d8d7 d2f4".split(" ")),
  };

  expect(explainMove(pinnedButDefended).kind).not.toEqual("trapped");
  expect(explainMove(checkFirst)).toMatchObject({ kind: "allowsSacrifice", piece: "q", within: 3, isDiscovery: true });
});

test("still counts a sacrifice when a later exchange is only half done", () => {
  const line = "d6g3 h2g3 d8d4 c1d2 e8c8 e1c1 d8d7 d2f4 d4c5 d1d7 f6d7 f1e2".split(" ");
  const reason = explainMove({
    fen: "r2qk2r/ppp2ppp/2bbpn2/4Q1N1/4P3/2N5/PPP3PP/R1B1KB1R w KQkq - 3 10",
    san: "Qd4",
    before: evaluation(230, ["e5a5"]),
    after: evaluation(500, line),
  });

  expect(reason).toMatchObject({ kind: "allowsSacrifice", given: "b", piece: "q", within: 3 });
});

test("doesn't call it an attack on the king when the queens come off", () => {
  const line = "e5c3 b2c3 d8d1 e1d1 e8c8 d1e2 h8e8 h1e1".split(" ");
  const reason = explainMove({
    fen: "r2qk2r/ppp2ppp/2n2n2/4b3/4P3/5B1P/PPP2PP1/RNBQK2R w KQkq - 1 9",
    san: "Nc3",
    before: evaluation(150, "d1d8 a8d8 c2c3 e8g8 e1e2".split(" ")),
    after: evaluation(0, line),
  });

  expect(reason.kind).not.toEqual("kingAttack");
});
