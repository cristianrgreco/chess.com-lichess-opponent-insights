import { bestLineOf } from "@/game/lines.js";
import { turnOf } from "@/game/moments.js";
import { playableMoves, showQuiz } from "@/game/puzzle.js";
import { quizOf } from "@/game/quiz.js";
import {
  chanceShown,
  clocksAt,
  describeBoard,
  keepSentence,
  openingView,
  positionShown,
  showLine,
  showMain,
  showMoment,
} from "@/game/view.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { answerWith } from "./support/answered.js";

describe("the view that a game opens on", () => {
  test("is the turning point, with nothing selected", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-031");

    expect(openingView(game, analysis, { isFromCard: false, focus: null })).toEqual({
      mode: "game",
      selected: null,
      position: 27,
    });
  });

  test("is the end of a game without a turning point", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-047");

    expect(showMain(game, analysis).position).toEqual(game.positions.length - 1);
  });

  test("is the move that the link names, when it's one of the moments", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-031");
    const other = analysis.moments.find(({ isTurn }) => !isTurn);

    expect(openingView(game, analysis, { isFromCard: false, focus: other.ply })).toEqual({
      mode: "game",
      selected: other.ply,
      position: other.ply + 1,
      avoiding: null,
    });
    expect(openingView(game, analysis, { isFromCard: false, focus: 0 })).toEqual(showMain(game, analysis));
  });

  test("keeps what it said at first, and says nothing of another move that takes its place", () => {
    const openedOn = { selected: 32, avoiding: null };

    expect(keepSentence({ selected: 32, avoiding: 2 }, openedOn).avoiding).toBeNull();
    expect(keepSentence({ selected: 32, avoiding: null }, { selected: 32, avoiding: 2 }).avoiding).toBe(2);
    expect(keepSentence({ selected: 20, avoiding: 1 }, { selected: 32, avoiding: 2 }).avoiding).toBeNull();
  });

  test("is the move that the extension's card was about", async () => {
    const { game, analysis } = await analyseRecorded("lichess-113", { startsWithHook: true });

    expect(openingView(game, analysis, { isFromCard: true, focus: null }).position).toEqual(analysis.hook.ply + 1);
  });

  test("is the puzzle, when the card was about a missed mate", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-037");
    const { kind, ply } = analysis.hook;
    expect(kind).toEqual("missedMate");
    const moments = [...analysis.moments, { ply, mine: true, isTurn: false }];

    expect(openingView(game, { ...analysis, moments }, { isFromCard: false, focus: ply })).toMatchObject({
      mode: "try",
      quiz: { ply, isMate: true },
      fen: game.positions[ply],
    });
  });
});

test("shows the position, the chances and the board of the game, a puzzle and a line", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  const { chances } = analysis;
  const turn = turnOf(analysis);
  const onGame = showMoment(turn);
  const onQuiz = showQuiz(onGame, quizOf(game, analysis, turn));
  const line = bestLineOf(game, analysis, turn);
  const onLine = showLine(onGame, { line, step: 0 });

  expect([onGame, onQuiz, onLine].map(positionShown)).toEqual([27, 26, 26]);
  expect([onGame, onQuiz, onLine].map((view) => chanceShown(view, chances))).toEqual([
    chances[27],
    chances[26],
    line.chance,
  ]);
  const [move] = playableMoves(onQuiz.fen);
  expect(chanceShown(answerWith(game, onQuiz, move, { chance: 12 }), chances)).toEqual(12);
  expect(describeBoard(game, onGame, turn, true).fen).toEqual(game.positions[27]);
  expect(describeBoard(game, onQuiz, turn, true).fen).toEqual(game.positions[26]);
  expect(describeBoard(game, onLine, turn, true).fen).toEqual(line.fen);
});

test("keeps the answer off the board until the player asks for it", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-014");
  const chance = analysis.moments.find(({ ply }) => ply === 28);
  const arrowsWhen = (isRevealed) => describeBoard(game, showMoment(chance), chance, isRevealed).arrows;

  expect(arrowsWhen(true)).toHaveLength(1);
  expect(arrowsWhen(false)).toHaveLength(0);
});

test("shows the better move even when it was with the piece that moved away", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-054");
  const turn = turnOf(analysis);
  const boardWhen = (isRevealed) => describeBoard(game, showMoment(turn), turn, isRevealed);

  expect(game.moves[turn.ply].uci).toEqual("c5c6");
  expect(boardWhen(false).arrows).toEqual([]);
  expect(boardWhen(true)).toMatchObject({
    fen: game.positions[turn.ply + 1],
    marks: { c5: "bad", c6: "bad" },
    arrows: [{ uci: "c5b6", tone: "good" }],
  });
});

test("starts a puzzle without the line that was shown before it", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  const turn = turnOf(analysis);
  const onLine = showLine(showMoment(turn), { line: bestLineOf(game, analysis, turn), step: 2 });

  const onQuiz = showQuiz(onLine, quizOf(game, analysis, turn));
  expect(onQuiz).toMatchObject({ mode: "try", step: 0 });
  expect(onQuiz.line).toBeUndefined();
});

test("shows each player's clock after their last move, and the full time before it", () => {
  const move = (ply, clock) => ({ ply, clock, mine: ply % 2 === 0 });
  const game = { timeControl: { initial: 300 }, moves: [move(0, 299), move(1, 298), move(2, 290)] };

  expect(clocksAt(game, 0)).toEqual({ yours: 300, theirs: 300 });
  expect(clocksAt(game, 1)).toEqual({ yours: 299, theirs: 300 });
  expect(clocksAt(game, 3)).toEqual({ yours: 290, theirs: 298 });
  expect(clocksAt({ timeControl: null, moves: [] }, 0)).toEqual({ yours: null, theirs: null });
});
