import { Chess } from "chess.js";
import { canContinueFrom, isPlayedOut, judge, judgeOnLine, movesFrom, playAnswer, startPuzzle } from "@/game/puzzle.js";
import { quizOf } from "@/game/quiz.js";
import { describeCard, describePracticeCard } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";
import { GAPS } from "./support/gaps.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

const SCORES_FOR_THEM = [-1000, 0, 1000];
const texts = Object.keys(LANGUAGES).map(createText);

let puzzles;
beforeAll(async () => {
  const analysed = await Promise.all(readableGames().map(({ id }) => analyseRecorded(id)));
  puzzles = analysed.flatMap(({ game, analysis }) =>
    [null, ...analysis.moments].flatMap((moment) => {
      const quiz = quizOf(game, analysis, moment);
      return quiz ? [{ game, analysis, moment, quiz }] : [];
    }),
  );
}, 60_000);

function legalMoves(fen) {
  const squares = new Set(new Chess(fen).moves({ verbose: true }).map(({ from }) => from));
  return Array.from(squares).flatMap((square) => movesFrom(fen, square));
}

const judgeAs = (score, { game, quiz }, move) =>
  judge({ evaluate: async (fen) => ({ ...(await sayItIsLosing(fen)), cp: score }) }, game, quiz, move);

const withAttempt = (view, move, verdict) => ({ ...view, attempt: { move, status: "judged", ...verdict } });

function describeEverywhere({ game, analysis, moment, quiz }, view) {
  const options = { moment, quiz, reply: null, canContinue: canContinueFrom(view) };
  const isPractised = moment?.isTurn && moment.mine;
  return texts.flatMap((text) => [
    describeCard(text, game, analysis, { ...options, view: { ...view, mode: "try" } }),
    ...(isPractised ? [describePracticeCard(text, game, analysis, { ...options, view })] : []),
  ]);
}

const wordsOn = ({ heading, swing = "", sentences, buttons }) => [
  heading,
  swing,
  ...sentences,
  ...buttons.map(({ label }) => label),
];

test("answers every legal move at every step of every puzzle, in every language", async () => {
  const problems = [];
  function read(puzzle, view) {
    try {
      const cards = describeEverywhere(puzzle, view);
      const gaps = cards.flatMap(wordsOn).filter((words) => typeof words !== "string" || GAPS.test(words));
      if (gaps.length === 0) return cards;
      problems.push([puzzle.game.id, view.attempt?.move.san, ...gaps]);
    } catch (err) {
      problems.push([puzzle.game.id, view.attempt?.move.san, err.message]);
    }
    return [];
  }

  for (const puzzle of puzzles) {
    let view = startPuzzle(puzzle.quiz);
    while (view) {
      const isAnswerOffered = read(puzzle, view)[0]?.buttons.some(({ action }) => action === "showAnswer");
      if (isAnswerOffered) read(puzzle, { ...view, isShown: true });
      const [first, ...others] = legalMoves(view.fen);
      const [good, ...worse] = await Promise.all(SCORES_FOR_THEM.map((score) => judgeAs(score, puzzle, first)));
      for (const verdict of worse) read(puzzle, withAttempt(view, first, verdict));
      let next = null;
      for (const move of [first, ...others]) {
        const onLine = judgeOnLine(view, move);
        const tried = withAttempt(view, move, onLine ?? good);
        read(puzzle, tried);
        if (onLine && !isPlayedOut(view)) next = playAnswer(tried);
      }
      view = next;
    }
  }

  expect(problems).toEqual([]);
}, 60_000);

test("says that a threat is gone when the searches disagree about what it would have won", () => {
  const isAboutIt = ({ game, moment }) => game.id === "chesscom-039" && moment?.reason.kind === "ignoredMaterialThreat";
  const { game, analysis, moment, quiz } = puzzles.find(isAboutIt);
  const move = legalMoves(quiz.fen).find(({ san }) => san === quiz.answer);
  const view = withAttempt(startPuzzle(quiz), move, { isGood: true, chance: 90, reply: null });

  const { sentences } = describeCard(createText("en"), game, analysis, {
    view: { ...view, mode: "try" },
    moment,
    quiz,
    reply: null,
  });

  expect(moment.reason.gain).toBeNull();
  expect(sentences).toContain(`${moment.reason.reply} isn’t possible any more.`);
});
