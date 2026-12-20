import { Chess } from "chess.js";
import { analyseGame } from "@insights/analysis.js";
import {
  arrowOf,
  bestLineOf,
  judge,
  mateQuiz,
  movesFrom,
  openingMoment,
  quizOf,
  replyLineOf,
  turnOf,
} from "@/game/moments.js";
import { readAnswers, readGames, toGame } from "../../../insights/tests/support/games.js";
import { createRecordedEngine } from "../../../insights/tests/support/recorded-engine.js";

const answers = readAnswers();

async function analyse(id) {
  const game = toGame(readGames().find((data) => data.id === id));
  return { game, analysis: await analyseGame(game, createRecordedEngine(game, answers[id])) };
}

test("offers the lost game's turning move again", async () => {
  const { game, analysis } = await analyse("chesscom-031");
  const turn = turnOf(analysis);

  expect(quizOf(game, analysis, turn)).toMatchObject({ ply: 26, played: "Nb5" });
  expect(arrowOf(game, turn)).toEqual({ uci: "c2a4", tone: "bad" });
  expect(bestLineOf(game, analysis, turn)).toMatchObject({ start: 26, tone: "good" });
  expect(replyLineOf(game, analysis, turn)).toMatchObject({ start: 27, tone: "bad" });
});

test("offers the winning answer to their mistake", async () => {
  const { game, analysis } = await analyse("chesscom-037");
  const turn = turnOf(analysis);

  expect(turn.mine).toBe(false);
  expect(quizOf(game, analysis, turn)).toMatchObject({ ply: turn.ply + 1, isReply: true });
  expect(replyLineOf(game, analysis, turn)).toBeNull();
});

test("offers a safe move after losing on time", async () => {
  const { game, analysis } = await analyse("chesscom-047");

  expect(quizOf(game, analysis, null)).toMatchObject({ ply: game.positions.length - 1, isSafeMove: true });
});

test("opens on the move that the card was about", async () => {
  const { analysis } = await analyse("lichess-113");

  expect(openingMoment(analysis)).toMatchObject({ ply: analysis.hook.ply, isOnCard: true });
  expect(openingMoment({ ...analysis, hook: null })).toBeNull();
});

test("doesn't ask for a better move than a fair one", async () => {
  const { game, analysis } = await analyse("chesscom-082");
  const onCard = openingMoment(analysis);

  expect(onCard.reason.kind).toEqual("notAMistake");
  expect(quizOf(game, analysis, onCard)).toBeNull();
});

test("every line and quiz can be played on the board", async () => {
  for (const id of ["chesscom-003", "chesscom-010", "chesscom-062", "lichess-106", "lichess-204"]) {
    const { game, analysis } = await analyse(id);
    for (const moment of analysis.moments) {
      const quiz = quizOf(game, analysis, moment);
      const lines = [bestLineOf(game, analysis, moment), replyLineOf(game, analysis, moment)].filter(Boolean);

      expect(lines.every(({ moves }) => moves.length > 0)).toBe(true);
      if (quiz) expect(new Chess(game.positions[quiz.ply]).turn()).toEqual(game.colour);
    }
  }
});

test("only a mate solves a mate puzzle", async () => {
  const { game, analysis } = await analyse("chesscom-037");
  const quiz = mateQuiz(game, analysis.hook.ply);

  expect(quiz.answer).toMatch(/#$/);
  expect(await judge(null, game, quiz, { san: quiz.answer })).toMatchObject({ isGood: true });
  expect(await judge(null, game, quiz, { san: quiz.played })).toMatchObject({ isGood: false });
});

test.each([
  [-60, true],
  [300, false],
])("judges a move by what it leaves you with: %i for them", async (cp, isGood) => {
  const engine = { evaluate: async () => ({ cp, mate: null, pv: ["e7e5"] }) };
  const game = { positions: [new Chess().fen()] };
  const [move] = movesFrom(game.positions[0], "e2").filter(({ to }) => to === "e4");

  expect(await judge(engine, game, { ply: 0, top: 55 }, move)).toMatchObject({ isGood, reply: "e5" });
});

test("promotes to a queen", () => {
  expect(movesFrom("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7")).toMatchObject([{ to: "a8", san: "a8=Q" }]);
});
