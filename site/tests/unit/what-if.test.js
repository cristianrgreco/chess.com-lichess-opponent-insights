import { Chess } from "chess.js";
import { bestLineOf } from "@/game/lines.js";
import { turnOf } from "@/game/moments.js";
import { askNext, playableMoves } from "@/game/puzzle.js";
import { questionAt, quizOf } from "@/game/quiz.js";
import { chanceShown, describeBoard, positionShown, showLine, showMain, showMoment } from "@/game/view.js";
import {
  answerWhatIf,
  askQuestion,
  backToGame,
  branchOf,
  canPick,
  fenShown,
  findLateQuestion,
  findMove,
  isSolved,
  judgedTry,
  pathOf,
  pickPiece,
  playFollowing,
  questionFor,
  toldOf,
  triedShown,
  walkTo,
  withAnswers,
} from "@/game/what-if.js";
import { analyseRecorded, recordedGames } from "../../../insights/tests/support/recorded-analysis.js";
import { answerWith, askQuiz, playMove, withAnswer } from "./support/answered.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

const WHITE_LOST = "chesscom-031";
const SQUARES = Array.from({ length: 64 }, (_, i) => "abcdefgh"[i % 8] + (Math.floor(i / 8) + 1));
const FAILED = { status: "failed", problem: "download" };

const at = (position) => ({ mode: "game", selected: null, position });
const answeredWith = (after, following = []) => ({ status: "answered", moment: { before: 60, after }, following });
const sansOf = ({ tried }) => tried.map(({ san }) => san);
const answersOf = ({ tried, answers }) => tried.map((move) => answers.get(move)?.status);

function play(game, view, from, to) {
  const picked = pickPiece(game, view, from);
  return playMove(
    game,
    picked,
    findMove(game, picked, to),
    questionFor(game, picked, () => null),
  );
}

let game;
let analysis;
beforeAll(async () => {
  ({ game, analysis } = await analyseRecorded(WHITE_LOST));
});

describe("trying a move", () => {
  test("goes on from the position that's shown, and says that it's being checked", () => {
    const view = play(game, at(26), "a4", "c2");

    expect(sansOf(view)).toEqual(["Qxc2"]);
    expect(answersOf(view)).toEqual(["checking"]);
    expect(triedShown(view)).toMatchObject({ index: 0, ply: 26 });
    expect(fenShown(game, view)).toEqual(view.tried[0].fen);
    expect(positionShown(view)).toEqual(26);
  });

  test("has no move for a square that the piece can't go to, and lets go of it there", () => {
    const picked = pickPiece(game, at(26), "a4");

    expect(findMove(game, picked, "h8")).toBeUndefined();
    expect(pickPiece(game, picked, "h8").picked).toBeNull();
    expect(findMove(game, at(26), "c2")).toBeUndefined();
  });

  test("changes to another piece, and puts the same one back", () => {
    const picked = pickPiece(game, at(26), "a4");

    expect(pickPiece(game, picked, "e2").picked).toEqual("e2");
    expect(pickPiece(game, picked, "a4").picked).toBeNull();
  });
});

describe("trying the move that was just played again", () => {
  test("goes back one move, and later to where the page was", () => {
    const opening = showMain(game, analysis);
    expect(opening.position).toEqual(27);
    const picked = pickPiece(game, opening, "a4");
    expect(picked).toMatchObject({ position: 26, picked: "a4" });

    const view = playMove(game, picked, findMove(game, picked, "c2"));

    expect(triedShown(view).ply).toEqual(26);
    expect(backToGame(view)).toEqual(opening);
  });

  test("picks the piece that moved where it came from", () => {
    expect(game.moves[26].san).toEqual("Nb5");

    expect(pickPiece(game, at(27), "b5")).toMatchObject({ position: 26, picked: "c3" });
  });

  test("keeps the position for the player whose turn it is", () => {
    expect(pickPiece(game, at(27), "c2")).toMatchObject({ position: 27, picked: "c2" });
  });

  test("isn't possible before the first move", () => {
    expect(canPick(game, at(0), "e7")).toBe(false);
    expect(pickPiece(game, at(0), "e7")).toMatchObject({ position: 0, picked: null });
  });

  test("isn't what a press on an empty square does, or one on a piece that can be taken", () => {
    const picked = pickPiece(game, at(27), "c2");

    expect(canPick(game, at(27), "a5")).toBe(false);
    expect(findMove(game, picked, "a4")).toMatchObject({ san: "Bxa4" });
    expect(canPick(game, picked, "e3")).toBe(false);
  });

  test("works on a tried move too, and keeps those before it", () => {
    const first = play(game, at(26), "a2", "a3");
    const second = play(game, first, "c2", "a4");
    const again = play(game, second, "a4", "g6");

    expect(sansOf(second)).toEqual(["a3", "Bxa4"]);
    expect(sansOf(again)).toEqual(["a3", "Bg6"]);
  });
});

test("keeps the answer on the card for a piece that goes back, until the player steps elsewhere", () => {
  const second = play(game, play(game, at(26), "a4", "a7"), "b8", "a7");
  const picked = pickPiece(game, second, "a7");
  expect(picked).toMatchObject({ step: 1, picked: "b8" });
  expect(toldOf(picked)).toBe(second);

  const walked = pickPiece(game, withAnswers(walkTo(picked, 1), picked.answered.answers), "b8");

  expect(toldOf(walked)).toBe(walked);
});

describe("the answers", () => {
  let first;
  let second;
  beforeEach(() => {
    first = play(game, at(26), "a4", "a7");
    second = play(game, first, "b8", "a7");
  });

  test("belong to their moves, in whichever order they arrive", () => {
    const [queen, king] = second.tried;

    const later = withAnswer(second, king, answeredWith(20));
    expect(answersOf(later)).toEqual(["checking", "answered"]);

    const both = withAnswer(later, queen, answeredWith(15));
    expect(triedShown(both).answer.moment.after).toEqual(20);
    expect(triedShown(walkTo(both, 1)).answer.moment.after).toEqual(15);
  });

  test("are kept while the moves go on, and a failed one can be asked for again", () => {
    const answered = withAnswer(first, first.tried[0], answeredWith(15));
    const next = play(game, answered, "b8", "a7");
    expect(answersOf(next)).toEqual(["answered", "checking"]);

    const failed = withAnswer(next, next.tried[1], FAILED);
    expect(answersOf(failed)).toEqual(["answered", "failed"]);
    expect(answersOf(withAnswer(failed, next.tried[1], { status: "checking" }))).toEqual(["answered", "checking"]);
  });

  test("don't change what the page shows once their move is gone", () => {
    const [queen] = first.tried;
    const other = play(game, walkTo(first, 0), "a4", "c2");

    expect(triedShown(withAnswer(other, queen, answeredWith(15))).answer.status).toEqual("checking");
    for (const view of [at(26), null]) expect(withAnswers(view, new Map([[queen, answeredWith(15)]]))).toEqual(view);
  });

  test("show the last chance that's known until the next one arrives", () => {
    const { chances } = analysis;
    expect(chanceShown(first, chances)).toEqual(chances[26]);

    const answered = withAnswer(first, first.tried[0], answeredWith(15));
    expect(chanceShown(answered, chances)).toEqual(15);
    expect(chanceShown(play(game, answered, "b8", "a7"), chances)).toEqual(15);
  });
});

describe("walking back", () => {
  test("goes through the tried moves into the game", () => {
    const view = play(game, play(game, at(26), "a4", "a7"), "b8", "a7");
    const one = walkTo(view, 1);

    expect(fenShown(game, one)).toEqual(view.tried[0].fen);
    expect(triedShown(one).move).toBe(view.tried[0]);
    expect(walkTo(one, 0)).toEqual(at(26));
  });

  test("drops the moves after the one that's changed", () => {
    const view = play(game, play(game, at(26), "a4", "a7"), "b8", "a7");
    const other = play(game, walkTo(view, 1), "b8", "c8");

    expect(sansOf(other)).toEqual(["Qxa7+", "Kc8"]);
    expect(walkTo(other, 0)).toEqual(at(26));
  });
});

describe("a move where a better one is known", () => {
  const quizAt = (played, moment) => quizOf(played.game, played.analysis, moment);
  let quiz;
  beforeAll(() => {
    quiz = quizAt({ game, analysis }, turnOf(analysis));
  });
  const moveTo = (fen, san) => playableMoves(fen).find((move) => move.san === san);
  const findQuestion = (fen) => (fen === quiz.fen ? { quiz, selected: null } : null);

  test("answers the puzzle, with or without its button, and from after the move that was played", () => {
    const story = showMain(game, analysis);
    const fromBoard = questionFor(game, pickPiece(game, story, "a4"), findQuestion);

    expect(fromBoard).toEqual({ ...askQuiz(quiz), position: story.position, home: story });
    const fromButton = questionFor(game, { ...askQuiz(quiz), picked: "a4" }, findQuestion);
    expect(fromButton).toMatchObject({ mode: "try", picked: null });
    expect(questionFor(game, at(20), findQuestion)).toBeNull();
  });

  test("is asked wherever the page shows its position, and nowhere else", () => {
    const line = bestLineOf(game, analysis, turnOf(analysis));
    const shown = (step) => showLine(showMain(game, analysis), { line, step });

    expect(questionFor(game, shown(0), findQuestion)).toMatchObject({ quiz });
    expect(questionFor(game, shown(1), () => ({ quiz }))).toBeNull();
  });

  test("is the same one for both key moves that lead to it, and knows the move from the game", async () => {
    const shared = [];
    for (const { id } of recordedGames()) {
      const played = await analyseRecorded(id);
      const quizzes = played.analysis.moments.map((moment) => quizAt(played, moment)).filter(Boolean);
      for (const [i, quiz] of quizzes.entries()) {
        if (quiz.ply !== quizzes[i + 1]?.ply) continue;
        shared.push(id);
        expect(quiz).toEqual(quizzes[i + 1]);
        expect(quiz.played).toEqual(played.game.moves[quiz.ply].san);
        const moments = played.analysis.moments.filter(({ mine, ply }) => !mine || ply !== quiz.ply);
        const theirs = moments.find(({ ply }) => ply === quiz.ply - 1);
        const early = quizOf(played.game, { ...played.analysis, moments }, theirs);
        expect(early).toMatchObject({ isReply: true, played: quiz.played, after: quiz.after });
      }
    }
    expect(shared.length).toBeGreaterThan(10);
  }, 60_000);

  test("doesn't know the move from the game after the opponent's slip when it was nearly as good", async () => {
    const replyAt = async (id, ply) => {
      const played = await analyseRecorded(id);
      return quizAt(
        played,
        played.analysis.moments.find((moment) => moment.ply === ply - 1),
      );
    };

    expect(await replyAt("chesscom-061", 42)).toMatchObject({ isReply: true, answer: "Nxe5" });
    expect(await replyAt("chesscom-061", 42)).not.toHaveProperty("played");
    expect(await replyAt("chesscom-062", 52)).toMatchObject({ isReply: true, played: "Rc7+" });
  });

  test("is still asked from the opponent's move when the player's own has nothing to ask", async () => {
    const played = await analyseRecorded("chesscom-035");
    const [theirs, own] = [23, 24].map((at) => played.analysis.moments.find(({ ply }) => ply === at));
    const fair = { ...own, reason: { ...own.reason, kind: "notAMistake" } };
    const moments = played.analysis.moments.map((moment) => (moment === own ? fair : moment));

    const quiz = quizOf(played.game, { ...played.analysis, moments }, theirs);

    expect(quiz).toMatchObject({ isReply: true, answer: "Qxg4" });
  });

  test("is found by its position", () => {
    const asked = analysis.moments.map((moment) => quizOf(game, analysis, moment)).filter(Boolean);
    expect(asked.length).toBeGreaterThan(2);

    for (const { ply, fen } of asked) {
      expect(questionAt(game, analysis, new Map(), fen).quiz).toMatchObject({ ply, fen });
    }
    expect(questionAt(game, analysis, new Map(), game.positions[1])).toBeNull();
  });

  test("has to be explained first when the slip there isn't a key move", () => {
    const { ply, reason } = analysis.moments.find(({ mine, isTurn }) => mine && !isTurn);
    const moments = analysis.moments.filter((moment) => ![ply, ply - 1].includes(moment.ply));
    const ask = (explained) => questionAt(game, { ...analysis, moments }, explained, game.positions[ply]);

    expect(ask(new Map())).toEqual({ unexplained: [ply, ply - 1] });
    expect(ask(new Map([[ply, { reason }]]))).toEqual({ unexplained: [ply - 1] });
    const explained = [ply, ply - 1].map((one) => [one, analysis.moments.find((moment) => moment.ply === one)]);
    expect(ask(new Map(explained))).toMatchObject({ moment: { ply }, quiz: { ply } });
  });

  test("is the player's own when the opponent's move before it was a slip too", async () => {
    const played = await analyseRecorded("chesscom-035");
    const yours = played.analysis.moments.find(({ ply }) => ply === 24);

    const { moment } = questionAt(played.game, played.analysis, new Map(), played.game.positions[24]);

    expect(moment).toBe(yours);
  });

  test("keeps the chance that the story gives the move from the game", async () => {
    const question = askQuiz(quiz);
    const answerTo = async (san) => {
      const move = moveTo(quiz.fen, san);
      const asked = playMove(game, question, move, question);
      return (await answerWhatIf({ evaluate: sayItIsLosing }, game, asked, move)).moment;
    };

    expect((await answerTo(quiz.played)).after).toEqual(quiz.after);
    expect((await answerTo("Qxa7+")).after).not.toEqual(quiz.after);
  });

  test.each([
    [77, false],
    [85, true],
  ])("never calls a move good that's worse than the one from the game, which isn't: %i%%", async (chance, isGood) => {
    const won = await analyseRecorded("chesscom-062");
    const reply = quizAt(
      won,
      won.analysis.moments.find(({ ply }) => ply === 51),
    );
    expect([reply.top, reply.after].map(Math.round)).toEqual([95, 84]);

    const king = answerWith(won.game, askQuiz(reply), moveTo(reply.fen, "Kh1"), { chance });

    expect(judgedTry(king).attempt).toMatchObject({ isGood, chance });
  });

  test("is asked late only about the first move that's tried, and goes back to the slip that it's about", async () => {
    const found = { ...showMoment({ ply: quiz.ply }), quiz };
    const view = play(game, at(quiz.ply), "a4", "a7");
    const findLate = async () => found;
    const question = await findLateQuestion(view, findLate);
    expect(question).toEqual(askQuestion(found, view.home));

    const [move] = view.tried;
    const asked = withAnswers(view, new Map([[move, { ...answeredWith(12), question }]]));
    expect(asked).toMatchObject({ question, selected: quiz.ply });
    expect(judgedTry(asked).attempt.isGood).toBe(false);

    const further = play(game, view, "b8", "a7");
    expect(further.tried).toHaveLength(2);
    expect(findLateQuestion(further, findLate)).toBeNull();
    expect(findLateQuestion(asked, findLate)).toBeNull();
  });

  test("is judged on its own, and the moves after it aren't", () => {
    const question = askQuiz(quiz);
    const queen = answerWith(game, question, moveTo(quiz.fen, "Qxa7+"), { chance: 12, reply: "Kxa7" });
    const goneOn = play(game, queen, "b8", "a7");

    expect(judgedTry(queen)).toMatchObject({ quiz, step: 0, attempt: { isGood: false, chance: 12, reply: "Kxa7" } });
    expect(isSolved(queen)).toBe(false);
    expect(judgedTry(goneOn)).toBeNull();
    expect(judgedTry(walkTo(goneOn, 1)).attempt.move.san).toEqual("Qxa7+");
    expect(walkTo(goneOn, 0)).toBe(question);
  });

  test("keeps its answer while another piece is picked, until that one is let go or played", () => {
    const answered = answerWith(game, askQuiz(quiz), moveTo(quiz.fen, "Qxa7+"), { chance: 12, reply: "Kxa7" });

    const picked = pickPiece(game, answered, "c3");
    expect(picked).toMatchObject({ mode: "try", picked: "c3" });
    expect(toldOf(picked)).toBe(answered);
    expect(pickPiece(game, picked, "c3")).toBe(answered);
    expect(pickPiece(game, picked, "h8")).toBe(answered);

    const next = playMove(game, picked, findMove(game, picked, "b5"), questionFor(game, picked, findQuestion));
    expect(toldOf(next)).toBe(next);
    expect(sansOf(next)).toEqual(["Nb5"]);
  });

  test("compares it with the chance that the story gives the best move", async () => {
    const question = askQuiz(quiz);
    const move = moveTo(quiz.fen, "Qxa7+");
    const asked = playMove(game, question, move, question);

    const { moment } = await answerWhatIf({ evaluate: sayItIsLosing }, game, asked, move);

    expect(moment.before).toEqual(quiz.top);
  });

  test("that wins over several moves waits for the next one, which the player finds too", async () => {
    const won = await analyseRecorded("chesscom-014");
    const longer = quizAt(won, turnOf(won.analysis));
    expect(longer.line).toEqual(["Nc6", "Nc3", "Qxd4"]);
    const first = askQuiz(longer);
    const knight = moveTo(longer.fen, "Nc6");
    const asked = playMove(won.game, first, knight, first);
    const { following } = await answerWhatIf({ evaluate: sayItIsLosing }, won.game, asked, knight);
    expect(following.map(({ san }) => san)).toEqual(["Nc3", "Qxd4"]);

    const answered = answerWith(won.game, first, knight, { chance: longer.top, reply: "Nc3" });
    expect(judgedTry(answered).attempt).toMatchObject({ isGood: true, goesOn: true });
    expect(isSolved(answered)).toBe(false);

    const second = askNext(first, knight);
    const last = answerWith(won.game, second, moveTo(second.fen, "Qxd4"), { chance: longer.top });
    expect(sansOf(last)).toEqual(["Nc6", "Nc3", "Qxd4"]);
    expect(judgedTry(last)).toMatchObject({ step: 1, attempt: { isGood: true, goesOn: false } });
    expect(isSolved(last)).toBe(true);
    expect(walkTo(last, 2)).toBe(second);
  });
});

describe("from a line that the engine played", () => {
  let line;
  let onLine;
  beforeEach(() => {
    line = bestLineOf(game, analysis, turnOf(analysis));
    onLine = { ...showLine(showMoment(turnOf(analysis)), { line, step: 0 }), step: 1 };
  });

  test("goes on after the moves that were played, and back to the line's start", () => {
    const [{ san, fen }] = line.moves;
    const [reply] = playableMoves(fen, "f6");
    const view = play(game, onLine, "f6", reply.to);

    expect(sansOf(view)).toEqual([san, reply.san]);
    expect(answersOf(view)).toEqual([undefined, "checking"]);
    expect(positionShown(view)).toEqual(line.start);
    const start = walkTo(view, 0);
    expect(start).toMatchObject({ mode: "line", line, step: 0 });
    expect(fenShown(game, start)).toEqual(line.fen);
  });

  test("tries the line's own move again from before it", () => {
    const picked = pickPiece(game, onLine, line.moves[0].uci.slice(2, 4));

    expect(picked).toMatchObject({ mode: "line", step: 0, picked: line.moves[0].uci.slice(0, 2) });
  });
});

describe("what follows", () => {
  const answer = async (view) => {
    const move = view.tried.at(-1);
    return withAnswer(view, move, await answerWhatIf({ evaluate: sayItIsLosing }, game, view, move));
  };

  test("is played after the move, at once for those who prefer stillness", async () => {
    const view = await answer(play(game, at(26), "a4", "c2"));
    const { following } = triedShown(view).answer;
    expect(following).toHaveLength(1);

    expect(playFollowing(view, false)).toMatchObject({ step: 1, isPlayed: true, isWalked: false });
    const still = playFollowing(view, true);
    expect(still).toMatchObject({ step: 2, isWalked: true });
    expect(fenShown(game, still)).toEqual(following[0].fen);
    expect(triedShown(still).move.san).toEqual("Qxc2");
  });

  test("can be left with another move, which keeps the moves that were shown", async () => {
    const still = playFollowing(await answer(play(game, at(26), "a4", "c2")), true);
    const [shown] = triedShown(still).answer.following;
    const [next] = new Chess(shown.fen).moves({ verbose: true });

    const view = play(game, still, next.from, next.to);

    expect(sansOf(view)).toEqual(["Qxc2", shown.san, next.san]);
    expect(view.isPlayed).toBe(false);
  });

  test("is told from the player's side, whoever makes the move", async () => {
    const yours = await answer(play(game, at(26), "a4", "c2"));
    const theirs = await answer(play(game, yours, "f6", "e4"));

    expect(triedShown(yours).answer.moment).toMatchObject({ ply: 26, mine: true, after: expect.any(Number) });
    expect(triedShown(yours).answer.moment.after).toBeGreaterThan(90);
    expect(triedShown(theirs).answer.moment).toMatchObject({ ply: 27, mine: false });
    expect(triedShown(theirs).answer.moment.after).toBeLessThan(10);
  });
});

test("the game that a try would have made has its moves in place of the played ones", () => {
  const view = play(game, play(game, at(26), "a4", "a7"), "b8", "a7");
  const branch = branchOf(game, view);

  expect(branch.moves.slice(26).map(({ san, ply, mine }) => [san, ply, mine])).toEqual([
    ["Qxa7+", 26, true],
    ["Kxa7", 27, false],
  ]);
  expect(branch.positions).toHaveLength(branch.moves.length + 1);
  const chess = new Chess();
  branch.moves.forEach(({ san }, ply) => {
    expect(chess.fen()).toEqual(branch.positions[ply]);
    chess.move(san);
  });
  expect(game.moves[26].san).toEqual("Nb5");
});

describe("the board", () => {
  test("marks the tried move, and its answer with an arrow, until another piece is picked", () => {
    const view = play(game, at(26), "a4", "a7");
    const [move] = view.tried;
    expect(describeBoard(game, view, null, true)).toMatchObject({ fen: move.fen, marks: { a4: "on", a7: "on" } });
    const moment = { mine: true, before: 92, after: 15, reason: { kind: "losesMaterial" } };

    const answered = withAnswer(view, move, { status: "answered", moment, following: [{ uci: "b8a7" }] });

    expect(describeBoard(game, answered, null, true)).toMatchObject({
      marks: { a4: "bad", a7: "bad" },
      arrows: [{ uci: "b8a7", tone: "plain" }],
    });
    expect(describeBoard(game, pickPiece(game, answered, "b8"), null, true)).toMatchObject({
      arrows: [],
      picked: "b8",
      targets: expect.arrayContaining(["a7"]),
    });
  });

  test("points to the answer that the card names, and never to a better move that's still hidden", () => {
    const view = play(game, at(26), "a4", "c4");
    const reason = { kind: "missesPiece", bestUci: "a4c2" };
    const moment = { mine: true, before: 92, after: 60, reason };

    const answered = withAnswer(view, view.tried[0], { status: "answered", moment, following: [{ uci: "d7d5" }] });

    expect(describeBoard(game, answered, null, true).arrows).toEqual([{ uci: "d7d5", tone: "plain" }]);
  });

  test.each([
    ["the player's", 26, "a4", "c2", "good"],
    ["the opponent's", 27, "f6", "e4", "on"],
  ])("marks %s move that the engine would play too", (_, position, from, to, tone) => {
    const view = play(game, at(position), from, to);
    const moment = {
      mine: position === 26,
      isEnginesChoice: true,
      before: 92,
      after: 92,
      reason: { kind: "notAMistake" },
    };

    const answered = withAnswer(view, view.tried[0], { status: "answered", moment, following: [{ uci: "d7d5" }] });

    expect(describeBoard(game, answered, null, true)).toMatchObject({
      marks: { [from]: tone, [to]: tone },
      arrows: [{ uci: "d7d5", tone: "plain" }],
    });
  });

  test("shows no arrow of the key move while a piece is picked there", () => {
    const moment = turnOf(analysis);
    const view = showMain(game, analysis);
    expect(describeBoard(game, view, moment, true).arrows).toHaveLength(1);

    expect(describeBoard(game, pickPiece(game, view, "c2"), moment, true).arrows).toEqual([]);
  });
});

test("never picks a piece that can't be moved, and never plays an illegal move", () => {
  const problems = [];
  let played = 0;
  for (const recorded of recordedGames().slice(0, 25)) {
    for (let position = 0; position < recorded.positions.length; position += 9) {
      for (const square of SQUARES) {
        const picked = pickPiece(recorded, at(position), square);
        const isPicked = picked.picked !== null;
        if (isPicked !== canPick(recorded, at(position), square)) problems.push([recorded.id, position, square]);
        if (!isPicked) continue;
        const fen = fenShown(recorded, picked);
        for (const target of describeBoard(recorded, picked, null, true).targets) {
          const view = playMove(recorded, picked, findMove(recorded, picked, target));
          played++;
          const [{ san, fen: after }] = pathOf(view);
          if (new Chess(fen).move(san).after !== after) problems.push([recorded.id, position, square, target]);
        }
      }
    }
  }

  expect(problems).toEqual([]);
  expect(played).toBeGreaterThan(1000);
}, 60_000);
