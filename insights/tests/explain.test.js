import { agreeOn, explainMove } from "../src/explain.js";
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

const QUEENS_FACE_EACH_OTHER = "4qbk1/8/8/8/4Q3/N2P4/8/6K1 b - - 0 1";
const explainTheQuietMove = (bestLine) =>
  explainMove({
    fen: QUEENS_FACE_EACH_OTHER,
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
