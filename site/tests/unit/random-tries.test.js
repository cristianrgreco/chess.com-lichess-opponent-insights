import { isDeepStrictEqual } from "node:util";
import { Chess } from "chess.js";
import { bestLineOf, replay } from "@/game/lines.js";
import { askNext, showQuiz } from "@/game/puzzle.js";
import { questionAt, quizOf } from "@/game/quiz.js";
import { showLine, showMoment } from "@/game/view.js";
import {
  askQuestion,
  fenShown,
  findLateQuestion,
  findMove,
  homeOf,
  judgedTry,
  pathOf,
  pickPiece,
  playFollowing,
  questionFor,
  startWhatIf,
  stepOf,
  toldOf,
  walkTo,
  withAnswers,
} from "@/game/what-if.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";

const WALKS = 100;
const STEPS = 40;
const USUAL = ["play", "pickTheMovedPiece"];

function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  return { below: (limit) => Math.floor(next() * limit), pick: (items) => items[Math.floor(next() * items.length)] };
}

const answerTo = (move) => ({
  status: "answered",
  moment: { ply: 0, mine: true, before: 50, after: 40, reason: { kind: "notAMistake" } },
  following: replay(move.fen, new Chess(move.fen).moves().slice(0, 1)),
});

function squaresToPlayFrom(fen) {
  const chess = new Chess(fen);
  const pieces = chess.board().flatMap((rank) => rank.filter((piece) => piece?.color === chess.turn()));
  return pieces.map(({ square }) => square);
}

function whatThePlayerCanDo({ game, analysis, moment, quiz, answers, random }, view) {
  const told = toldOf(view);
  const judged = judgedTry(told);
  const fen = fenShown(game, view);
  const lastMove = pathOf(view)[stepOf(view) - 1] ?? game.moves[view.position - 1];
  const targets = view.picked ? new Chess(fen).moves({ square: view.picked, verbose: true }) : [];

  function play() {
    const move = findMove(game, view, random.pick(targets).to);
    const find = (at) => {
      const found = questionAt(game, analysis, new Map(), at);
      return found?.quiz
        ? { ...(found.moment ? showMoment(found.moment) : { selected: null }), quiz: found.quiz }
        : null;
    };
    const isLate = random.below(2) === 0;
    const tried = startWhatIf(game, view, move, questionFor(game, view, isLate ? () => null : find));
    const isAskedLate = isLate && findLateQuestion(tried, () => Promise.resolve(null)) !== null;
    const late = isAskedLate ? find(tried.base.fen) : null;
    answers.set(move, { ...answerTo(move), question: late ? askQuestion(late, tried.home) : tried.question });
    return tried;
  }

  return {
    ...(targets.length > 0 && { play }),
    ...(lastMove && { pickTheMovedPiece: () => pickPiece(game, view, lastMove.uci.slice(2, 4)) }),
    pickAPiece: () => pickPiece(game, view, random.pick(squaresToPlayFrom(fen))),
    ...(view.mode === "whatIf" && { step: () => walkTo(view, random.below(pathOf(view).length + 1)) }),
    ...(view.mode === "line" && {
      step: () => ({ ...view, step: random.below(view.line.moves.length + 1), picked: null, isWalked: true }),
    }),
    ...(told.mode === "whatIf" && {
      seeWhatFollows: () => playFollowing(told, random.below(2) === 0),
      goBackToTheGame: () => homeOf(told),
    }),
    ...(judged?.attempt.goesOn && { findTheNextMove: () => askNext(told.question, judged.attempt.move) }),
    ...(view.yours && { goBackToTheirTry: () => view.yours.view }),
    showABetterMove: () =>
      showLine(told, { line: bestLineOf(game, analysis, moment, judged?.step), step: 1, isWalked: true }),
    tryItYourself: () => showQuiz(showMoment(moment), quiz),
  };
}

function walk(played, seed) {
  const answers = new Map();
  const random = createRandom(seed);
  const trail = [];
  let chosen = showMoment(played.moment);
  let lastTold = null;
  let kept = 0;
  const report = (problem) => ({ problem: [`walk ${seed}`, ...trail.slice(-8), problem].join(" > "), kept });

  for (let i = 0; i < STEPS; i++) {
    const view = withAnswers(chosen, answers);
    const told = toldOf(view);
    if (told !== view) {
      kept++;
      const letGo = withAnswers(pickPiece(played.game, view, view.picked), answers);
      if (!isDeepStrictEqual(told, lastTold)) return report("the card says something else");
      if (!isDeepStrictEqual(letGo, lastTold)) return report("letting go leads somewhere else");
    }
    if (!view.picked) lastTold = view;
    const actions = whatThePlayerCanDo({ ...played, answers, random }, view);
    const usual = USUAL.filter((name) => name in actions);
    const name = random.pick(usual.length > 0 && random.below(3) > 0 ? usual : Object.keys(actions));
    trail.push(name);
    chosen = actions[name]();
  }
  return { problem: null, kept };
}

test.each(["chesscom-031", "chesscom-035", "chesscom-014", "lichess-130"])(
  "keeps the last answer while a piece is in hand, and never brings back an older one: %s",
  async (id) => {
    const { game, analysis } = await analyseRecorded(id);
    const puzzles = analysis.moments.flatMap((moment) => {
      const quiz = quizOf(game, analysis, moment);
      return quiz ? [{ game, analysis, moment, quiz }] : [];
    });

    const walks = Array.from({ length: WALKS }, (_, i) => walk(puzzles[i % puzzles.length], i + 1));

    expect(walks.flatMap(({ problem }) => problem ?? [])).toEqual([]);
    expect(walks.reduce((sum, { kept }) => sum + kept, 0)).toBeGreaterThan(WALKS);
  },
);
