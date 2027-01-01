import { Chess } from "chess.js";
import { answerObjection, askForLine, bestLineOf, continueFrom, replyLineOf } from "@/game/lines.js";
import { compareTrade } from "@/game/material.js";
import { answerOf, isPlain } from "@/game/moments.js";
import {
  canContinueFrom,
  expectedMove,
  hasBetterMove,
  isPlayedOut,
  judge,
  judgeOnLine,
  playableMoves,
  playAnswer,
  startPuzzle,
} from "@/game/puzzle.js";
import { quizOf } from "@/game/quiz.js";
import { objectionTo, showLine, showMain, showMoment } from "@/game/view.js";
import { answerWhatIf, playFollowing, startWhatIf, withAnswer } from "@/game/what-if.js";
import { describeCard, describePracticeCard, describePracticeLine } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, readableGames, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { GAPS } from "./support/gaps.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

const EVERY_FEW = 10;
const SCORES_FOR_THEM = [-1000, 0, 1000];
const GOOD = { isGood: true, chance: 90, reply: null };
const texts = Object.keys(LANGUAGES).map(createText);

let analysed;
let puzzles;
beforeAll(async () => {
  analysed = await Promise.all(readableGames().map(({ id }) => analyseRecorded(id)));
  puzzles = analysed.flatMap(({ game, analysis }) =>
    [null, ...analysis.moments].flatMap((moment) => {
      const quiz = quizOf(game, analysis, moment);
      return quiz ? [{ game, analysis, moment, quiz }] : [];
    }),
  );
}, 60_000);

function legalMoves(fen) {
  const squares = new Set(new Chess(fen).moves({ verbose: true }).map(({ from }) => from));
  return Array.from(squares).flatMap((square) => playableMoves(fen, square));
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

function playUntilQuiet(fen, line, least) {
  const chess = new Chess(fen);
  line.every((san, i) => (i < least || san.includes("x")) && chess.move(san));
  return chess.fen();
}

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

test("shows a line after every button of every key move, in every language", async () => {
  const engine = { evaluate: sayItIsLosing };
  const problems = [];
  const pressed = new Set();

  async function follow({ game, analysis, moment, quiz }, view) {
    const reply = view.mode === "game" && moment ? replyLineOf(game, analysis, moment) : null;
    const objection = objectionTo(game, view);
    const options = { view, moment, quiz, reply, objection, canContinue: view.mode === "try" && canContinueFrom(view) };
    const cards = texts.map((text) => describeCard(text, game, analysis, options));
    const gaps = cards.flatMap(wordsOn).filter((words) => typeof words !== "string" || GAPS.test(words));
    if (gaps.length > 0) problems.push([game.id, moment?.ply, ...gaps]);
    const lines = {
      showBest: () => (moment ? bestLineOf(game, analysis, moment) : askForLine(engine, game, analysis, quiz)),
      showReply: () => reply,
      showWhatIf: () => answerObjection(engine, objection),
      showNext: () => continueFrom(engine, view),
    };
    for (const { action } of cards[0].buttons.filter(({ action }) => action in lines)) {
      pressed.add(action);
      const line = await lines[action]();
      await follow({ game, analysis, moment, quiz }, showLine(view, { line, step: 0 }));
    }
  }

  for (const { game, analysis } of analysed) {
    for (const moment of [null, ...analysis.moments]) {
      const quiz = quizOf(game, analysis, moment);
      const views = [moment ? showMoment(moment) : showMain(game, analysis)];
      if (quiz) {
        const [move] = legalMoves(quiz.fen);
        const verdict = await judgeAs(SCORES_FOR_THEM[0], { game, quiz }, move);
        views.push(withAttempt({ ...startPuzzle(quiz), mode: "try" }, move, verdict));
        if (quiz.top) views.push(withAttempt(views.at(-1), move, { ...verdict, chance: quiz.top - 8 }));
      }
      for (const view of views) {
        await follow({ game, analysis, moment, quiz }, view).catch(({ message }) =>
          problems.push([game.id, moment?.ply, message]),
        );
      }
    }
  }

  expect(problems).toEqual([]);
  expect(Array.from(pressed).sort()).toEqual(["showBest", "showNext", "showReply", "showWhatIf"]);
}, 60_000);

test("answers a tried move at every key move, in every language", async () => {
  const problems = [];
  const kinds = new Set();

  async function read({ game, analysis }, position, move, engine) {
    const asked = startWhatIf(game, { mode: "game", selected: null, position }, move);
    const answered = withAnswer(asked, move, await answerWhatIf(engine, game, asked, move));
    const failed = withAnswer(asked, move, { status: "failed", problem: "download" });
    const cards = [asked, failed, answered, playFollowing(answered, true)].map((view) =>
      texts.map((text) => describeCard(text, game, analysis, { view, moment: null })),
    );
    const gaps = cards
      .flat()
      .flatMap(wordsOn)
      .filter((words) => typeof words !== "string" || GAPS.test(words));
    if (gaps.length > 0) problems.push([game.id, position, move.san, ...gaps]);
    kinds.add(answered.answers.get(move).moment.reason.kind);
  }

  for (const { game, analysis } of analysed) {
    for (const { ply } of analysis.moments) {
      const moves = legalMoves(game.positions[ply]);
      const some = moves.filter((_, i) => i % EVERY_FEW === ply % EVERY_FEW);
      const real = moves.find(({ uci }) => uci === game.moves[ply].uci);
      if (real) await read({ game, analysis }, ply, real, recordedEngine(game));
      for (const [i, move] of some.entries()) {
        const cp = SCORES_FOR_THEM[i % SCORES_FOR_THEM.length];
        const engine = { evaluate: async (fen) => ({ ...(await sayItIsLosing(fen)), cp }) };
        await read({ game, analysis }, ply, move, engine).catch(({ message }) =>
          problems.push([game.id, ply, move.san, message]),
        );
      }
    }
  }

  expect(problems).toEqual([]);
  expect(kinds.size).toBeGreaterThan(15);
}, 60_000);

test("plays the better move from where the player is, after a good one at any step of any puzzle", () => {
  const problems = [];
  let later = 0;
  for (const { game, analysis, moment, quiz } of puzzles.filter(({ quiz }) => quiz.top !== undefined)) {
    let view = startPuzzle(quiz);
    while (view) {
      const best = expectedMove(view);
      const [other] = legalMoves(view.fen).filter(({ san }) => san !== best);
      const answer = legalMoves(view.fen).find(({ san }) => san === best);
      const tried = other && { ...withAttempt(view, other, { ...GOOD, chance: quiz.top - 8 }), mode: "try" };
      if (tried) {
        const line = bestLineOf(game, analysis, moment, view.step);
        const cards = texts.flatMap((text) => [
          describeCard(text, game, analysis, { view: showLine(tried, { line, step: 0 }), moment, quiz }),
          describePracticeLine(text, game, analysis, { view: tried, moment, line, isLast: false }),
        ]);
        const isRight = hasBetterMove(tried) && line.fen === view.fen && line.moves[0]?.san === best;
        const isCompared = cards.every(
          ({ sentences }) => sentences.at(-1).includes(other.san) || /both|обоих/.test(sentences.at(-1)),
        );
        const gaps = cards.flatMap(wordsOn).filter((words) => typeof words !== "string" || GAPS.test(words));
        if (!isRight || !isCompared || gaps.length > 0) problems.push([game.id, moment.ply, view.step, ...gaps]);
        if (view.step > 0) later++;
      }
      const onLine = judgeOnLine(view, answer);
      view = onLine && !isPlayedOut(view) ? playAnswer(withAttempt(view, answer, onLine)) : null;
    }
  }

  expect(problems).toEqual([]);
  expect(later).toBeGreaterThan(20);
});

test("has nothing to say about what follows once the game is over", () => {
  const after = (fen) => ({ quiz: { isMate: false, line: ["Qf7"] }, attempt: { isGood: true, move: { fen } } });

  expect(canContinueFrom(after("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"))).toBe(false);
  expect(canContinueFrom(after("7k/4Q3/6K1/8/8/8/8/8 b - - 0 1"))).toBe(true);
});

test("only says that you've won what's still won when the captures are over", () => {
  const text = createText("en");
  const claims = [];
  for (const { game, analysis, moment, quiz } of puzzles.filter(({ quiz }) => quiz.wins && quiz.line.length > 0)) {
    let view = startPuzzle(quiz);
    let tried;
    do {
      const move = legalMoves(view.fen).find(({ san }) => san === quiz.line[view.step * 2]);
      tried = withAttempt(view, move, judgeOnLine(view, move));
      view = isPlayedOut(view) ? null : playAnswer(tried);
    } while (view);
    const { sentences } = describeCard(text, game, analysis, { view: { ...tried, mode: "try" }, moment, quiz });
    const [, claimed] = sentences.join(" ").match(/You’ve won (.*?)\./) ?? [];
    const settled = playUntilQuiet(quiz.fen, answerOf(moment), Math.max(quiz.line.length, moment.reason.within ?? 0));
    const shown = text.language.trade(compareTrade(game.positions[moment.ply], settled, game.side), {
      isPlain: isPlain(analysis),
    });
    if (claimed) claims.push({ id: game.id, claimed, shown });
  }

  expect(claims.length).toBeGreaterThan(10);
  expect(claims.filter(({ claimed, shown }) => shown !== claimed)).toEqual([]);
});

test("doesn't say that a piece was in danger when the reason isn't about a threat", () => {
  const isAboutIt = ({ game, moment }) => game.id === "chesscom-092" && moment?.reason.kind === "gainsTime";
  const { game, analysis, moment, quiz } = puzzles.find(isAboutIt);
  const after = legalMoves(quiz.fen).filter(
    ({ fen }) => !playableMoves(fen, moment.reason.replyUci.slice(0, 2)).length,
  );
  const sentences = after.flatMap((move) => {
    const view = { ...withAttempt(startPuzzle(quiz), move, { ...GOOD, reply: "a6" }), mode: "try" };
    return describeCard(createText("en"), game, analysis, { view, moment, quiz }).sentences;
  });

  expect(sentences.join(" ")).toContain("isn’t possible any more");
  expect(sentences.join(" ")).not.toContain("can’t win your");
});

test("says that a threat is gone when the searches disagree about what it would have won", () => {
  const answerTo = ({ fen, answer }) => legalMoves(fen).find(({ san }) => san === answer);
  const isAboutIt = ({ moment, quiz }) =>
    moment?.reason.kind === "ignoredMaterialThreat" &&
    !playableMoves(answerTo(quiz).fen, moment.reason.replyUci.slice(0, 2)).length;
  const { game, analysis, moment, quiz: agreed } = puzzles.find(isAboutIt);
  const quiz = { ...agreed, wins: { ...agreed.wins, gain: null } };
  const move = answerTo(quiz);
  const view = withAttempt(startPuzzle(quiz), move, GOOD);

  const { sentences } = describeCard(createText("en"), game, analysis, {
    view: { ...view, mode: "try" },
    moment,
    quiz,
    reply: null,
  });

  expect(sentences).toContain(`${moment.reason.reply} isn’t possible any more.`);
});
