import { Chess } from "chess.js";
import { analyseGame } from "@insights/analysis.js";
import { explainMove } from "@insights/explain.js";
import { findTemptingCapture } from "@insights/missed.js";
import { bestLineOf, findObjection, replyLineOf } from "@/game/lines.js";
import { arrowOf, howItTurned, isAdviceKnown, isSmall, openingMoment, turnOf } from "@/game/moments.js";
import { askNext, expectedMove, goesOn, judge, nextReplyOf, playableMoves, startPuzzle } from "@/game/puzzle.js";
import { isAllLearned, mateQuiz, nextInsight, quizOf } from "@/game/quiz.js";
import { describeCard } from "@/text/describe-card.js";
import { describeAdvice } from "@/text/describe.js";
import { createText } from "@/text/index.js";
import { answerWith, askQuiz } from "./support/answered.js";
import { analyseRecorded, readableGames, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";

test("offers the lost game's turning move again", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  const turn = turnOf(analysis);

  expect(quizOf(game, analysis, turn)).toMatchObject({ ply: 26, played: "Nb5" });
  expect(arrowOf(turn)).toEqual({ uci: "c2a4", tone: "bad" });
  expect(bestLineOf(game, analysis, turn)).toMatchObject({ start: 26, tone: "good" });
  expect(replyLineOf(game, analysis, turn)).toMatchObject({ start: 27, tone: "bad" });
});

test("offers the winning answer to their mistake, unless the player found it", async () => {
  const missed = await analyseRecorded("chesscom-014");
  const chance = missed.analysis.moments.find(({ ply }) => ply === 28);
  expect(quizOf(missed.game, missed.analysis, chance)).toMatchObject({ ply: 29, isReply: true, answer: "Nc6" });

  const found = await analyseRecorded("chesscom-037");
  const turn = turnOf(found.analysis);
  expect(turn.mine).toBe(false);
  expect(quizOf(found.game, found.analysis, turn)).toBeNull();
  expect(replyLineOf(found.game, found.analysis, turn)).toBeNull();
});

test("never gives a tip that the moves still to be explained would replace", async () => {
  const text = createText("en");
  for (const game of readableGames().filter(({ result }) => result !== "lost")) {
    const tips = [];
    await analyseGame(game, recordedEngine(game), {
      onUpdate(latest) {
        if (latest.phase !== "reading") tips.push(isAdviceKnown(game, latest) && describeAdvice(text, game, latest));
      },
    });

    const shown = tips.slice(tips.findIndex(Boolean));
    expect(new Set(shown)).toEqual(new Set([tips.at(-1)]));
  }
}, 60_000);

test("offers a safe move after losing on time", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-047");

  expect(quizOf(game, analysis, null)).toMatchObject({ ply: game.positions.length - 1, isSafeMove: true });
});

test("opens on the move that the card was about", async () => {
  const { analysis } = await analyseRecorded("lichess-113", { startsWithHook: true });

  expect(openingMoment(analysis)).toMatchObject({ ply: analysis.hook.ply, isOnCard: true });
});

test("doesn't ask for a better move than a fair one", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  const fair = { ...turnOf(analysis), reason: { kind: "notAMistake" } };

  expect(quizOf(game, analysis, fair)).toBeNull();
});

test("every line and quiz can be played on the board", async () => {
  for (const id of ["chesscom-003", "chesscom-010", "chesscom-062", "lichess-106", "lichess-204"]) {
    const { game, analysis } = await analyseRecorded(id);
    for (const moment of analysis.moments) {
      const quiz = quizOf(game, analysis, moment);
      const lines = [bestLineOf(game, analysis, moment), replyLineOf(game, analysis, moment)].filter(Boolean);

      expect(lines.every(({ moves }) => moves.length > 0)).toBe(true);
      if (quiz) expect(new Chess(game.positions[quiz.ply]).turn()).toEqual(game.colour);
    }
  }
});

test("never calls a move small that cost a lot, even without a reason for it", () => {
  const moment = (before, after) => ({ isTurn: false, isOnCard: false, reason: { kind: "better" }, before, after });

  expect(isSmall(moment(50, 38))).toBe(true);
  expect(isSmall(moment(50, 35))).toBe(false);
  expect(isSmall(moment(35, 50))).toBe(false);
});

test("only a mate solves a mate puzzle", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-037");
  const quiz = mateQuiz(game, analysis.hook.ply);

  expect(quiz.answer).toMatch(/#$/);
  const question = startPuzzle(quiz);
  expect(judge(question, { san: quiz.answer })).toMatchObject({ isGood: true });
  expect(judge(question, { san: quiz.played })).toMatchObject({ isGood: false });
});

test.each([
  ["nearly as much as the best", 55, 46, true],
  ["clearly less than the best", 55, 44, false],
  ["enough to win, if less than the best", 95, 76, true],
])("judges a move that leaves you %s: %i%% and %i%%", (_, top, after, isGood) => {
  const question = { step: 0, quiz: { line: [], top } };

  expect(judge(question, { san: "e4" }, { before: 20, after })).toEqual({ isGood, chance: after });

test("takes a move that keeps the win as safe, in a game that was only lost on the clock", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-047");
  const question = startPuzzle(quizOf(game, analysis, null));
  const judgeAt = (after) => judge(question, { san: "e4" }, { before: 95, after }).isGood;

  expect(judgeAt(70)).toBe(true);
  expect(judgeAt(69)).toBe(false);
});
});

test("judges nothing before Stockfish has answered, unless the move is the puzzle's own", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-014");
  const quiz = quizOf(game, analysis, turnOf(analysis));

  expect(judge(startPuzzle(quiz), { san: "a6" })).toBeNull();
  expect(judge(startPuzzle(quiz), { san: "Nc6" })).toEqual({ isGood: true, isOnLine: true, chance: quiz.top });
});

test("promotes to a queen", () => {
  expect(playableMoves("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7")).toMatchObject([{ to: "a8", san: "a8=Q" }]);
});

const linesOf = async (id) => {
  const { game, analysis } = await analyseRecorded(id);
  return new Map(
    analysis.moments.map((moment) => [moment.ply, quizOf(game, analysis, moment)?.line.join(" ") ?? null]),
  );
};

test.each([
  ["chesscom-014", 29, "Nc6 Nc3 Qxd4"],
  ["chesscom-035", 10, "Nxd5 Be6 Bxd6"],
  ["chesscom-014", 28, "Nc6 Nc3 Qxd4"],
  ["chesscom-002", 15, "Nxe5 Nxb3 axb3"],
  ["lichess-205", 37, "Nxf2 Kg2 Nxd1 Rxd1 Qd4 Ne4 Qxe5"],
])("plays %s on from ply %i until something is won", async (id, ply, line) => {
  expect((await linesOf(id)).get(ply)).toEqual(line);
});

test("asks for every move of a win, with their best answers in between", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-014");
  const first = askQuiz(quizOf(game, analysis, turnOf(analysis)));
  const play = ({ fen }, san) => playableMoves(fen).find((move) => move.san === san);

  expect(goesOn(first, play(first, "a6"))).toBe(false);
  const knight = play(first, "Nc6");
  expect(goesOn(first, knight)).toBe(true);
  expect(nextReplyOf(first)).toEqual("Nc3");

  const second = askNext(first, knight);
  expect(second).toMatchObject({ mode: "try", step: 1, answer: { san: "Nc3" } });
  expect(second.fen).toEqual(new Chess(knight.fen).move("Nc3").after);
  expect(expectedMove(second)).toEqual("Qxd4");
  const queen = play(second, "Qxd4");
  expect(judge(second, queen)).toMatchObject({ isGood: true, isOnLine: true });
  expect(goesOn(second, queen)).toBe(false);
});

test("shows a better move until what it wins is on the board", async () => {
  const { game, analysis } = await analyseRecorded("lichess-205");
  const moment = analysis.moments.find(({ ply }) => ply === 37);

  expect(bestLineOf(game, analysis, moment).moves.length).toBeGreaterThanOrEqual(moment.reason.within);
});

test.each([
  ["chesscom-028", ["Re8", "O-O", "Rxe5"]],
  ["lichess-204", ["Nxe5", "Bxd1", "Bb5+", "Qd7", "Bxd7+"]],
])("plays %s on when a better move only pays off later, and names what it won", async (id, line) => {
  const { game, analysis } = await analyseRecorded(id);
  const moment = analysis.moments.find(({ mine, reason }) => mine && reason.best === line[0]);

  const quiz = quizOf(game, analysis, moment);

  expect(quiz.line).toEqual(line);
  expect(quiz.won.gain.length).toBeGreaterThan(0);
});

test("stops at one move when nothing is won by playing on", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");

  expect(quizOf(game, analysis, turnOf(analysis))).toMatchObject({ line: [], won: null });
});

test("goes through a game's insights once each, the biggest swing first", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  const learned = new Set([turnOf(analysis).ply]);
  const visited = [];

  while (nextInsight(game, analysis, learned)) {
    expect(isAllLearned(game, analysis, learned)).toBe(false);
    const moment = nextInsight(game, analysis, learned);
    visited.push({ swing: Math.abs(moment.after - moment.before), position: quizOf(game, analysis, moment).ply });
    learned.add(moment.ply);
  }

  expect(visited.length).toBeGreaterThan(1);
  expect(visited[0].position).toBe(24);
  expect(visited.map(({ position }) => position)).not.toContain(25);
  expect(visited).toEqual(visited.toSorted((a, b) => b.swing - a.swing));
  expect(new Set([quizOf(game, analysis, turnOf(analysis)).ply, ...visited.map(({ position }) => position)]).size).toBe(
    visited.length + 1,
  );
  expect(isAllLearned(game, analysis, learned)).toBe(true);
});

test("offers no What if about a capture that ends the game", () => {
  const start = "8/5Q2/8/4q1r1/8/8/8/1k5K w - - 0 1";
  const move = { fen: new Chess(start).move("Qa2+").after };

  expect(findTemptingCapture(move.fen).san).toEqual("Kxa2");
  expect(findObjection(0, start, move, "Kc1")).toBeNull();
});

test.each([
  [85, "letGo"],
  [65, "lostLead"],
  [50, "turned"],
])("from %d%%, a slip that the player recovered from is called %s, in a loss or a draw", (before, heading) => {
  const analysis = { story: { isFinal: false } };

  expect(howItTurned({ result: "lost" }, analysis, { mine: true, before })).toEqual(heading);
  expect(howItTurned({ result: "drew" }, analysis, { mine: true, before })).toEqual(heading);
  expect(howItTurned({ result: "drew" }, analysis, { mine: false, before })).toEqual("turned");
});

const quizAfter = (fen, san, { best, reply, side }) => {
  const toPv = (from, line) => {
    const chess = new Chess(from);
    return line.split(" ").map((move) => {
      const { from: start, to, promotion = "" } = chess.move(move);
      return start + to + promotion;
    });
  };
  const next = new Chess(fen).move(san).after;
  const before = { cp: 0, mate: null, pv: toPv(fen, best) };
  const after = { cp: 600, mate: null, pv: toPv(next, reply) };
  const moment = { ply: 0, mine: side === new Chess(fen).turn(), reason: explainMove({ fen, san, before, after }) };
  const game = { side: side === "w" ? "white" : "black", positions: [fen, next], moves: [{ san }] };
  return quizOf(game, { chances: [50, 10, 10], moments: [moment] }, moment);
};

test("counts what the opponent took first, and what they take back", () => {
  const { won } = quizAfter("r2q1rk1/1Qp1n1pp/p1n2p2/3p1b2/1b1P4/P1N1PPB1/1PP4P/2R1KBNR b K - 0 12", "Bxc3+", {
    best: "Ra7 Qxa7 Nxa7 axb4 Nac6 Kf2",
    reply: "bxc3 Qe8 Qxc7 Bg6 Kf2 Nf5",
    side: "w",
  });

  expect(won).toEqual({ gain: [{ piece: "p", count: 1 }], price: [] });
});

test("asks for no move that only wins with another piece than a queen, because pawns become queens here", () => {
  const promoting = (best) =>
    quizAfter("8/5P1k/8/6q1/8/8/1K6/8 w - - 0 1", "Kb3", { best, reply: "Qf6 Kc4 Qxf7", side: "w" });

  expect(promoting("f8=N Kg7 Ne6 Kf6 Nxg5")).toBeNull();
  expect(promoting("f8=Q Qg7 Qxg7")).toMatchObject({ answer: "f8=Q" });
});

test.each([
  ["only a knight", "6bn/5Ppk/7p/8/8/8/8/K7 w - - 0 1", "f7", "f8=N#"],
  ["a queen or a rook", "k7/7P/K7/8/8/8/8/8 w - - 0 1", "h7", "h8=Q#"],
])("asks for a mate that the board can play, when %s gives it", (_, fen, pawn, mate) => {
  expect(mateQuiz({ positions: [fen], moves: [{ san: "Kb1" }] }, 0).answer).toEqual(mate);
  expect(playableMoves(fen, pawn).map(({ san }) => san)).toContain(mate);
});

test("asks for no move when a lost game ended in a position that was a draw already", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-047");
  const drawn = game.positions.at(-1).replace(/\d+ (\d+)$/, "100 $1");
  const positions = [...game.positions.slice(0, -1), drawn];

  expect(quizOf({ ...game, positions }, analysis, null)).toBeNull();
});

test("says where a pawn promoted, whatever the reason was", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  const fen = "6k1/4P1p1/7p/3p4/4n3/7P/r5P1/6K1 w - - 0 1";
  const reason = { kind: "fork", bestMoves: [], replyMoves: ["e8=Q+"], reply: "e8=Q+", replyUci: "e7e8" };
  const quiz = {
    ply: 1,
    fen,
    line: ["e8=Q+"],
    answer: "e8=Q+",
    wins: reason,
    top: 90,
    isReply: true,
    won: { gain: [{ piece: "q", count: 1 }], price: [{ piece: "p", count: 1 }] },
  };
  const [move] = playableMoves(fen, "e7");
  const view = answerWith(game, askQuiz(quiz), move, { chance: 90 });

  const { sentences } = describeCard(createText("en"), game, analysis, { view, moment: { ply: 0, reason }, quiz });

  expect(sentences).toEqual(["Your pawn promoted on e8."]);
});
