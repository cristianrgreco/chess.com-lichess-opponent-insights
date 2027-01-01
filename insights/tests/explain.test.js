import { analyseGame } from "../src/analysis.js";
import { agreeOn, explainMissedWin, explainMove, nameTarget } from "../src/explain.js";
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

const QUEENS_CAN_BE_TRADED = "4qbk1/8/8/8/4Q3/N2P4/8/6K1 b - - 0 1";
const explainTheQuietMove = (bestLine) =>
  explainMove({
    fen: QUEENS_CAN_BE_TRADED,
    san: "Kh8",
    before: evaluation(300, bestLine),
    after: evaluation(300, ["g1h1"]),
  });

test("doesn't say that a trade of queens wins the queen", () => {
  const trade = ["e8e4", "d3e4", "g8g7", "g1g2", "f8a3"];

  expect(explainTheQuietMove(trade).kind).not.toEqual("missesPiece");
});

test("keeps nothing of a reason that the searches disagree on", () => {
  const facts = {
    best: "a4",
    bestUci: "a2a4",
    reply: "Nxc4",
    replyUci: "e5c4",
    bestMoves: ["a4"],
    replyMoves: ["Nxc4"],
  };
  const quick = { kind: "kingAttack", checks: true, ...facts };
  const careful = { kind: "losesMaterial", gain: [{ piece: "n", count: 1 }], price: [], within: 3, ...facts };

  expect(agreeOn(quick, careful)).toEqual({ kind: "better", ...facts });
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

test("finds a missed win that's worth less material than what was lost, because only the chances decide", () => {
  const onlyTakingHolds = {
    fen: "4r1k1/pp3qpp/8/3Bp3/3N4/P3P1P1/5P1P/3R1RK1 b - - 1 25",
    san: "exd4",
    before: evaluation(190, "f7d5 d4f5 d5f3 f5h4 f3g4 d1d5 b7b6".split(" ")),
    after: evaluation(740, "d5f7 g8f7 d1d4 e8e7 f1d1 b7b5".split(" ")),
  };

  expect(explainMove(onlyTakingHolds)).toMatchObject({ kind: "pieceLeft", piece: "q" });
  expect(explainMissedWin(onlyTakingHolds)).toMatchObject({ kind: "missesPiece", best: "Qxd5", piece: "b" });
});

test("has no missed win to tell when the move lost nothing", () => {
  expect(explainMissedWin({ ...missedTheQueen, after: evaluation(20, ["e7e5", "f4e5", "d4e5", "d1e2"]) })).toBeNull();
});

test("doesn't call castling a discovered attack", () => {
  const castles = {
    fen: "3k4/8/8/8/8/8/8/R3K3 w Q - 0 1",
    san: "Kf2",
    before: evaluation(600, ["e1c1", "d8e7", "d1e1"]),
    after: evaluation(0, ["d8e7"]),
  };

  expect(explainMove(castles)).toMatchObject({ kind: "shouldCastle", best: "O-O-O+", isDiscovery: false });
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

test("doesn't call a piece lost when it's only traded for one just like it", () => {
  const rooksComeOff = {
    fen: "6k1/p4ppp/1p2p3/2b1P3/2Pr1n2/1P4B1/P4PBP/2K4R w - - 0 21",
    san: "Rd1",
    before: evaluation(-69, "g2f3 f4d3 c1b1 d3b4 a2a3 b4d3 f3e2 c5a3".split(" ")),
    after: evaluation(478, "d4d1 c1d1 f4g2 d1e2 g7g5 h2h3 g8g7 f2f4 g5f4".split(" ")),
  };

  expect(explainMove(rooksComeOff)).toMatchObject({ kind: "losesMaterial", gain: [{ piece: "b", count: 1 }] });
});

test("doesn't blame a move for a pawn that promotes in the best line too", () => {
  const bothPromote = {
    fen: "8/8/2KP4/4k3/p1p5/8/8/8 b - - 0 61",
    san: "a3",
    before: evaluation(0, "c4c3 d6d7 c3c2 d7d8q c2c1q c6b5 c1b1 b5a4 b1c2 a4b4 c2b1 b4c4".split(" ")),
    after: evaluation(392, "d6d7 e5e4 d7d8q a3a2 d8d5 e4e3 d5a5 e3d3 a5a2 c4c3 a2d5".split(" ")),
  };
  const onlyThisOne = { ...bothPromote, before: evaluation(0, "e5e6 c6c5 e6d7".split(" ")) };

  expect(explainMove(bothPromote).kind).not.toEqual("promotion");
  expect(explainMove(onlyThisOne)).toMatchObject({ kind: "promotion", square: "d8", within: 3 });
});

test("only names a threat that the move left standing", () => {
  const queenSteppedAway = {
    fen: "r4rk1/p1p2pp1/2pq3p/2b1pb2/2P1N3/3P4/PP3PPP/R1BQ1RK1 b - - 1 13",
    san: "Qg6",
    before: evaluation(63, "f5e4 d3e4 f8d8 d1d6 d8d6".split(" ")),
    after: evaluation(479, "e4c5 a8d8 d1e2 f8e8 f2f3 f5d3".split(" ")),
    threat: evaluation(547, "e4d6 c5d6 c1d2 f8d8 b2b4 d6f8".split(" ")),
  };

  expect(explainMove(queenSteppedAway)).toMatchObject({ kind: "better", reply: "Nxc5" });
});

test.each([
  [
    "8/p7/4p3/3Pk3/Q7/8/4qPPP/6K1 w - - 0 42",
    "h3",
    evaluation(420, ["g2g3", "e2e1", "g1g2"]),
    evaluation(0, ["e2e1", "g1h2", "e1f2", "d5e6", "e5e6"]),
    { cp: null, mate: 1, pv: ["e2e1"] },
  ],
  [
    "5r2/1pp3kp/p2p2p1/8/7q/1B2Q3/PP6/K4R2 w - - 7 39",
    "Qd3",
    evaluation(560, ["f1f8", "g7f8", "e3h6", "f8e7"]),
    evaluation(-11, ["f8f1", "d3f1", "h4e7", "a2a3", "c7c6", "f1c4"]),
    { cp: null, mate: 3, pv: ["f8f1", "b3d1", "f1d1", "e3c1", "d1c1"] },
  ],
])("doesn't talk about a threatened mate that the move stopped: %s, %s", (fen, san, before, after, threat) => {
  expect(explainMove({ fen, san, before, after, threat })).toMatchObject({ kind: "lostAdvantage" });
});

describe("a piece that attacks two at once", () => {
  const explainFork = (fen) =>
    explainMove({
      fen,
      san: "h3",
      before: evaluation(400, ["h2h4", "h7h6", "g2g3"]),
      after: evaluation(-100, ["f6d5", "e3d2", "d5c3", "d2c3", "h7h6", "g1h2", "g7g6", "c3c8"]),
    });

  test("is a fork when it can't be taken", () => {
    expect(explainFork("6k1/5ppp/4pn2/8/8/2R1Q3/5PPP/6K1 w - - 0 1")).toMatchObject({
      kind: "fork",
      targets: ["q", "r"],
    });
  });

  test("isn't one when a piece just like it can be given for it", () => {
    expect(explainFork("6k1/5ppp/4pn2/8/8/1BR1Q3/5PPP/6K1 w - - 0 1").kind).toBe("losesMaterial");
  });
});

test("calls a rook that's taken back the exchange, and not a rook", () => {
  const reason = explainMove({
    fen: "2k3r1/pbqnb3/1pn1p3/2ppP1p1/6Nr/P1PP1N2/1P2QPB1/R1B1R1K1 w - - 1 20",
    san: "Nfh2",
    before: evaluation(43, "f3h4 g5h4 f2f4 d5d4 g2f3 c5c4 d3c4 d7c5".split(" ")),
    after: evaluation(298, "g8h8 c1d2 c8b8 e2e3 d5d4 e3f3".split(" ")),
  });

  expect(reason).toMatchObject({
    kind: "missesMaterial",
    gain: [{ piece: "r", count: 1 }],
    price: [{ piece: "n", count: 1 }],
  });
});

test.each([
  [
    "the knight that was taken first",
    "r4rk1/pp3ppp/4b3/3n4/2B5/2N5/PP3PPP/R4RK1 b - - 0 20",
    "a6",
    "c4d5 e6d5 c3d5 a8d8 d5e3 f8e8",
    "n",
  ],
  [
    "the bishop that was taken first",
    "r4rk1/pp3ppp/2n5/8/3b4/4BN2/PP3PPP/R4RK1 b - - 0 20",
    "h6",
    "f3d4 c6d4 e3d4 a8d8 d4e3 f8e8",
    "b",
  ],
  [
    "the knight lost after the player's own move began a trade",
    "r1bq1rk1/pp3ppp/4p3/3n4/2BN4/8/PP3PPP/R2Q1RK1 w - - 0 13",
    "Bxd5",
    "e6d5 d4e6 c8e6 d1d2 d8d6 a1d1 a8d8",
    "n",
  ],
  [
    "the queen that a pawn took as it became another",
    "r2q2k1/4Pppp/8/8/8/8/5PPP/6K1 b - - 0 30",
    "h6",
    "e7d8q a8d8 g1h1 d8d2 h1g1 d2d4",
    "q",
  ],
])("names %s", (_, fen, san, line, piece) => {
  const kingsOnly = ["g8h8", "g1h1", "h8g8", "h1g1", "g8h8", "g1h1", "h8g8"];
  const whiteFirst = ["g1h1", "g8h8", "h1g1", "h8g8", "g1h1", "g8h8"];
  const before = evaluation(0, fen.includes(" b ") ? kingsOnly : whiteFirst);

  expect(explainMove({ fen, san, before, after: evaluation(500, line.split(" ")) }).gain).toEqual([
    { piece, count: 1 },
  ]);
});

test("says that a move attacks a piece only when that piece doesn't just take it", () => {
  const reasonFor = (answer) =>
    explainMove({
      fen: "r5k1/5ppp/1q6/8/8/7P/5PP1/4R1K1 w - - 0 30",
      san: "Kh1",
      before: evaluation(150, `e1e6 ${answer} g1h2 h7h6 h2g1 g8h7`.split(" ")),
      after: evaluation(50, "h7h6 h1g1 g8h7 g1h1 h7g8 h1g1".split(" ")),
    });

  expect(reasonFor("b6b2")).toMatchObject({ kind: "gainsTime", piece: "q" });
  expect(reasonFor("b6e6").kind).not.toBe("gainsTime");
});

test("names the bishop that was won, and not the knight that was traded for the other bishop", () => {
  const reason = explainMove({
    fen: "rn3rk1/ppq2ppp/2p5/3p2b1/3P4/3B1Q2/PPPN1PPP/R3R1K1 b - - 0 12",
    san: "Bf6",
    before: evaluation(0, "g7g6 g2g3 b8d7 c2c3 a8e8 a2a4".split(" ")),
    after: evaluation(600, "f3f5 g7g6 f5f6 b8a6 d3a6 b7a6 f6f3 f8e8".split(" ")),
  });

  expect(reason).toMatchObject({ kind: "losesMaterial", gain: [{ piece: "b", count: 1 }], price: [] });
});

test.each([
  ["when there's nothing else to say", ["c6c1", "g1h2", "h7h6"], { kind: "allowsMate", moves: 9 }],
  ["but not when a piece is lost", "c6c3 g1h2 h7h6 h2g1 g7g6".split(" "), { kind: "pieceLeft", piece: "r" }],
])("tells a mate that's too far away to see %s", (_, pv, reason) => {
  const fen = "6k1/5ppp/2q5/8/8/2R5/5PPP/6K1 w - - 0 1";
  const after = { cp: null, mate: 9, pv };

  expect(
    explainMove({ fen, san: "h3", before: evaluation(0, "g2g4 h7h6 h2h3 g7g6 g1h2".split(" ")), after }),
  ).toMatchObject(reason);
});

test("names the piece that the best answer attacks, when it had to move", () => {
  const afterTheQueenCameOut = "r1b1kb1r/ppppqppp/2n2n2/4P3/3p4/2P2N2/PP2QPPP/RNB1KB1R b KQkq - 2 6";
  const reasonFor = (replyMoves) => ({ kind: "better", replyMoves });

  expect(nameTarget(reasonFor(["d3", "Qd1", "d6"]), afterTheQueenCameOut).target).toBe("q");
  expect(nameTarget(reasonFor(["d3", "Qxd3", "d6"]), afterTheQueenCameOut).target).toBeUndefined();
  expect(nameTarget(reasonFor(["d3", "Be3", "dxe2"]), afterTheQueenCameOut).target).toBe("q");
  expect(nameTarget(reasonFor(["d3", "Be3", "d6"]), afterTheQueenCameOut).target).toBeUndefined();
  expect(nameTarget(reasonFor(["d6", "Bg5", "dxe5"]), afterTheQueenCameOut).target).toBeUndefined();
});

test.each([
  ["moves onto the queen's line", "5k2/7r/8/8/4Q3/8/5P1P/6K1 b - - 0 1", ["Rh4", "Qe2", "Kg8"], "q"],
  ["attacked the queen before", "4r1k1/8/8/8/4Q3/8/5PPP/6K1 b - - 0 1", ["Re6", "Qd3", "Re1+"], undefined],
  ["gives check", "6k1/8/8/4n3/8/8/3Q1P1P/6K1 b - - 0 1", ["Nf3+", "Kg2", "Nxd2"], undefined],
])("names what's attacked only when that's news: the piece %s", (_, fen, replyMoves, target) => {
  expect(nameTarget({ kind: "better", replyMoves }, fen).target).toBe(target);
});
