import { Chess } from "chess.js";
import { answerObjection, askForLine, bestLineOf, replyLineOf } from "@/game/lines.js";
import { compareTrade } from "@/game/material.js";
import { answerOf, isPlain } from "@/game/moments.js";
import { askNext, expectedMove, goesOn, hasBetterMove, playableMoves } from "@/game/puzzle.js";
import { mateQuiz, quizOf } from "@/game/quiz.js";
import { objectionTo, showLine, showMain, showMoment } from "@/game/view.js";
import { answerWhatIf, isSolved, judgedTry, playFollowing } from "@/game/what-if.js";
import { describeCard, describePracticeCard, describePracticeLine } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, readableGames, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { answerWith, askQuiz, playMove, withAnswer } from "./support/answered.js";
import { GAPS } from "./support/gaps.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

const EVERY_FEW = 10;
const SCORES_FOR_THEM = [-1000, 0, 1000];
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

const scoring = (cp) => ({ evaluate: async (fen) => ({ ...(await sayItIsLosing(fen)), cp }) });

async function tryMove(engine, game, view, move) {
  const asked = playMove(game, view, move, view.mode === "try" ? view : null);
  return withAnswer(asked, move, await answerWhatIf(engine, game, asked, move));
}

function describeEverywhere({ game, analysis, moment, quiz }, view) {
  const isPractised = moment?.isTurn && moment.mine;
  const isDone = isSolved(view);
  return texts.flatMap((text) => [
    describeCard(text, game, analysis, { moment, quiz, reply: null, view }),
    ...(isPractised ? [describePracticeCard(text, game, analysis, { moment, view, isDone, isLast: false })] : []),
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
  const titles = new Set();
  function read(puzzle, view) {
    const tried = view.tried?.at(-1).san;
    try {
      const cards = describeEverywhere(puzzle, view);
      const gaps = cards.flatMap(wordsOn).filter((words) => typeof words !== "string" || GAPS.test(words));
      titles.add(cards[0].heading.replace(tried, "…"));
      if (gaps.length === 0) return cards;
      problems.push([puzzle.game.id, tried, ...gaps]);
    } catch (err) {
      problems.push([puzzle.game.id, tried, err.message]);
    }
    return [];
  }

  for (const puzzle of puzzles) {
    const { game, quiz } = puzzle;
    let question = askQuiz(quiz);
    while (question) {
      const isAnswerOffered = read(puzzle, question)[0]?.buttons.some(({ action }) => action === "showAnswer");
      if (isAnswerOffered) read(puzzle, { ...question, isShown: true });
      const moves = legalMoves(question.fen);
      for (const cp of SCORES_FOR_THEM) read(puzzle, await tryMove(scoring(cp), game, question, moves[0]));
      const next = moves.find((move) => goesOn(question, move));
      for (const move of [moves[0], next].filter(Boolean)) {
        read(puzzle, playMove(game, question, move, question));
      }
      for (const move of moves) read(puzzle, answerWith(game, question, move, { chance: 90 }));
      question = next ? askNext(question, next) : null;
    }
  }

  expect(problems).toEqual([]);
  expect(Array.from(titles)).toEqual(
    expect.arrayContaining(["… works", "… isn’t best", "… is good, but there’s better"]),
  );
}, 60_000);

test("shows what every button of every key move leads to, in every language", async () => {
  const engine = { evaluate: sayItIsLosing };
  const problems = [];
  const pressed = new Set();

  async function follow({ game, analysis, moment, quiz }, view, wasPlayed = false) {
    const reply = view.mode === "game" && moment ? replyLineOf(game, analysis, moment) : null;
    const objection = objectionTo(game, view);
    const options = { view, moment, quiz, reply, objection };
    const cards = texts.map((text) => describeCard(text, game, analysis, options));
    const gaps = cards.flatMap(wordsOn).filter((words) => typeof words !== "string" || GAPS.test(words));
    if (gaps.length > 0) problems.push([game.id, moment?.ply, ...gaps]);
    const judged = judgedTry(view);
    const show = (line) => showLine(view, { line, step: 0 });
    const views = {
      showBest: async () =>
        show(
          moment ? bestLineOf(game, analysis, moment, judged?.step) : await askForLine(engine, game, analysis, quiz),
        ),
      showReply: () => show(reply),
      showWhatIf: async () => show(await answerObjection(engine, objection)),
      playOn: () => playFollowing(view, true),
      askNext: () => askNext(view.question, judged.attempt.move),
    };
    const isNew = ({ action }) => action in views && !(action === "playOn" && wasPlayed);
    for (const { action } of cards[0].buttons.filter(isNew)) {
      pressed.add(action);
      await follow({ game, analysis, moment, quiz }, await views[action](), action === "playOn");
    }
  }

  for (const { game, analysis } of analysed) {
    for (const moment of [null, ...analysis.moments]) {
      const quiz = quizOf(game, analysis, moment);
      const views = [moment ? showMoment(moment) : showMain(game, analysis)];
      if (quiz) {
        const question = askQuiz(quiz);
        const moves = legalMoves(quiz.fen);
        const next = moves.find((move) => goesOn(question, move));
        views.push(await tryMove(engine, game, question, moves[0]));
        if (next) views.push(await tryMove(engine, game, question, next));
        if (quiz.top) {
          const nearly = { chance: quiz.top - 8 };
          views.push(answerWith(game, question, moves[0], nearly));
        }
      }
      for (const view of views) {
        await follow({ game, analysis, moment, quiz }, view).catch(({ message }) =>
          problems.push([game.id, moment?.ply, message]),
        );
      }
    }
  }

  expect(problems).toEqual([]);
  expect(Array.from(pressed).sort()).toEqual(["askNext", "playOn", "showBest", "showReply", "showWhatIf"]);
}, 60_000);

test("answers a tried move at every key move, in every language", async () => {
  const problems = [];
  const kinds = new Set();

  async function read({ game, analysis }, position, move, engine) {
    const asked = playMove(game, { mode: "game", selected: null, position }, move);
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
    let question = askQuiz(quiz);
    while (question) {
      const best = expectedMove(question);
      const moves = legalMoves(question.fen);
      const other = moves.find(({ san }) => ![best, quiz.played].includes(san));
      if (other) {
        const { fen, step } = question;
        const tried = answerWith(game, question, other, { chance: quiz.top - 8 });
        const line = bestLineOf(game, analysis, moment, step);
        const cards = texts.flatMap((text) => [
          describeCard(text, game, analysis, { view: showLine(tried, { line, step: 0 }), moment, quiz }),
          describePracticeLine(text, game, analysis, { view: tried, moment, line, isLast: false }),
        ]);
        const isRight = hasBetterMove(judgedTry(tried)) && line.fen === fen && line.moves[0]?.san === best;
        const isCompared = cards.every(
          ({ sentences }) => sentences.at(-1).includes(other.san) || /both|обоих/.test(sentences.at(-1)),
        );
        const gaps = cards.flatMap(wordsOn).filter((words) => typeof words !== "string" || GAPS.test(words));
        if (!isRight || !isCompared || gaps.length > 0) problems.push([game.id, moment.ply, step, ...gaps]);
        if (step > 0) later++;
      }
      const next = moves.find((move) => goesOn(question, move));
      question = next ? askNext(question, next) : null;
    }
  }

  expect(problems).toEqual([]);
  expect(later).toBeGreaterThan(20);
});

test("has nothing to say about what follows a mate, even before Stockfish has answered", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-037");
  const quiz = mateQuiz(game, analysis.hook.ply);
  const question = askQuiz(quiz);
  const buttonsAfter = (isWanted) => {
    const view = playMove(game, question, legalMoves(quiz.fen).find(isWanted), question);
    const { buttons } = describeCard(createText("en"), game, analysis, { view, moment: null, quiz });
    return buttons.map(({ action }) => action);
  };

  expect(buttonsAfter(({ san }) => san === quiz.answer)).not.toContain("playOn");
  expect(buttonsAfter(({ san }) => !san.endsWith("#"))).toContain("playOn");
});

test("only says that you've won what's still won when the captures are over", () => {
  const text = createText("en");
  const claims = [];
  for (const { game, analysis, moment, quiz } of puzzles.filter(({ quiz }) => quiz.wins && quiz.line.length > 0)) {
    const asked = quiz.isReply ? moment : analysis.moments.find(({ ply }) => ply === quiz.ply);
    let question = askQuiz(quiz);
    const answer = () => legalMoves(question.fen).find(({ san }) => san === expectedMove(question));
    while (goesOn(question, answer())) question = askNext(question, answer());
    const view = answerWith(game, question, answer(), { chance: quiz.top });
    const { sentences } = describeCard(text, game, analysis, { view, moment, quiz });
    const [, claimed] = sentences.join(" ").match(/You’ve won (.*?)\./) ?? [];
    const settled = playUntilQuiet(quiz.fen, answerOf(asked), Math.max(quiz.line.length, asked.reason.within ?? 0));
    const shown = text.language.trade(compareTrade(game.positions[asked.ply], settled, game.side), {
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
    const view = answerWith(game, askQuiz(quiz), move, { chance: 90 });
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
  const view = answerWith(game, askQuiz(quiz), move, { chance: 90 });

  const { sentences } = describeCard(createText("en"), game, analysis, { view, moment, quiz });

  expect(sentences).toContain(`${moment.reason.reply} isn’t possible any more.`);
});
