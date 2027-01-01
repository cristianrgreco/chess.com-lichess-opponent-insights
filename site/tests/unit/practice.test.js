import { Chess } from "chess.js";
import { patternOf } from "@/library/patterns.js";
import { countDue, findPuzzles, hasPuzzles, lessonOf, orderPuzzles, RESULTS } from "@/library/practice.js";
import { describePuzzleBoard, playableMoves } from "@/game/puzzle.js";
import { bestLineOf } from "@/game/lines.js";
import { playFollowing, startWhatIf, withAnswer } from "@/game/what-if.js";
import { describePracticeCard, describePracticeLine } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";
import { answerWith, askQuiz } from "./support/answered.js";

let games;
let stories;
let puzzles;

beforeAll(async () => {
  games = readableGames();
  const analysed = await Promise.all(games.map(({ id }) => analyseRecorded(id, { onlyTheStory: true })));
  stories = new Map(analysed.map(({ game, analysis }) => [game.id, analysis]));
  puzzles = findPuzzles(games, ({ id }) => stories.get(id));
}, 60_000);

test("takes the player's own turning points, never from a game they won", () => {
  expect(puzzles.length).toBeGreaterThan(15);
  for (const { game, moment, quiz } of puzzles) {
    expect(game.result).not.toEqual("won");
    expect(moment).toMatchObject({ mine: true, isTurn: true });
    expect(quiz.fen).toEqual(game.positions[moment.ply]);
  }
});

test("leaves out games that haven't been read yet", () => {
  expect(findPuzzles(games, () => undefined)).toEqual([]);
});

test("looks for one puzzle, and no further, to know whether there are any", () => {
  const storyOf = vi.fn(({ id }) => stories.get(id));

  expect(hasPuzzles(games, storyOf)).toBe(true);
  expect(storyOf).toHaveBeenLastCalledWith(puzzles[0].game);
  expect(hasPuzzles(games, () => undefined)).toBe(false);
});

test("works each puzzle out once, however often the list changes", () => {
  const again = findPuzzles([...games], ({ id }) => stories.get(id));

  expect(again.length).toBeGreaterThan(0);
  again.forEach((puzzle, i) => expect(puzzle).toBe(puzzles[i]));
});

test("can stick to one kind of mistake", () => {
  const threats = findPuzzles(games, ({ id }) => stories.get(id), "threat");

  expect(threats.length).toBeGreaterThan(1);
  expect(threats.every(({ analysis }) => patternOf(analysis) === "threat")).toBe(true);
});

test("brings back what was missed the next day, first, and what was found after two weeks", () => {
  const [missed, retried, found, fresh] = puzzles;
  const practised = {
    [missed.key]: { result: RESULTS.shown, day: 100 },
    [retried.key]: { result: RESULTS.later, day: 99 },
    [found.key]: { result: RESULTS.first, day: 100 },
  };
  const orderOn = (day) => orderPuzzles([missed, retried, found, fresh], practised, day);

  expect(orderOn(100)).toEqual([retried, fresh]);
  expect(orderOn(101)).toEqual([retried, missed, fresh]);
  expect(orderOn(114)).toEqual([retried, missed, fresh, found]);
  expect(countDue([missed, retried, found, fresh], practised, 101)).toEqual(2);
});

test("names what a set of mistakes had in common, if anything", () => {
  const threats = findPuzzles(games, ({ id }) => stories.get(id), "threat");

  expect(lessonOf(threats.slice(0, 2))).toEqual({ pattern: "threat", count: 2 });
  expect(lessonOf(threats.slice(0, 1))).toBeNull();
});

test("asks each question without giving the answer away, in every language", () => {
  for (const code of Object.keys(LANGUAGES)) {
    for (const { game, analysis, moment, quiz } of puzzles) {
      const view = askQuiz(quiz);
      const card = describePracticeCard(createText(code), game, analysis, {
        view,
        moment,
        isDone: false,
        isLast: false,
      });
      const words = card.sentences
        .join(" ")
        .replaceAll("\u2060", "")
        .split(/[\s…:,.]+/);
      if (analysis.level !== "plain") expect(words, `${game.id} ${code}`).not.toContain(quiz.answer);
      expect(card.buttons.map(({ action }) => action)).toEqual(["showAnswer", "skip"]);
    }
  }
});

test.each([
  ["download", ["askAgain", "showAnswer", "skip"]],
  ["engine", ["showAnswer", "skip"]],
])("after a move that couldn't be judged because of the %s, offers %j", (problem, expected) => {
  const [{ game, analysis, moment, quiz }] = puzzles;
  const question = askQuiz(quiz);
  const move = playableMoves(quiz.fen).find(({ san }) => san !== quiz.answer);
  const view = withAnswer(startWhatIf(game, question, move, question), move, { status: "failed", problem });
  const text = createText("en");
  const card = describePracticeCard(text, game, analysis, { view, moment });

  expect(card.heading).toEqual(text.t(`problem_${problem}`));
  expect(card.buttons.map(({ action }) => action)).toEqual(expected);
});

test.each([
  ["a good move that isn't the best", 8, "worksNearly", ["next", "showBest", "playOn"]],
  ["a move that's nearly as good", 3, "works", ["next", "playOn"]],
])("after %s, offers what's still to see", (_, less, heading, expected) => {
  const text = createText("en");
  for (const { game, analysis, moment, quiz } of puzzles) {
    const move = playableMoves(quiz.fen).find(({ san }) => ![quiz.answer, quiz.played].includes(san));
    const view = answerWith(game, askQuiz(quiz), move, { chance: quiz.top - less });
    const card = describePracticeCard(text, game, analysis, { view, moment, isDone: true });

    expect(card.heading).toEqual(text.t(heading, { move: move.san }));
    expect(card.buttons.map(({ action }) => action)).toEqual(expected);
  }
});

test("calls the move from the game no better than it was, and offers the answer", () => {
  const text = createText("en");
  for (const { game, analysis, moment, quiz } of puzzles) {
    const played = playableMoves(quiz.fen).find(({ san }) => san === quiz.played);
    const view = answerWith(game, askQuiz(quiz), played, { chance: quiz.after });
    const card = describePracticeCard(text, game, analysis, { view, moment });

    expect(card.heading.replaceAll("\u2060", "")).toEqual(`${quiz.played} isn’t best`);
    expect(card.sentences.join(" ")).not.toMatch(/left you at|you were/);
    const goesOn = !new Chess(played.fen).isGameOver();
    expect(card.buttons.map(({ action }) => action)).toEqual([...(goesOn ? ["playOn"] : []), "showAnswer", "skip"]);
  }
});

test("says how the better move compares with the player's, and nothing about the one from the game", () => {
  const text = createText("en");
  for (const { game, analysis, moment, quiz } of puzzles) {
    const move = playableMoves(quiz.fen).find(({ san }) => ![quiz.answer, quiz.played].includes(san));
    const line = bestLineOf(game, analysis, moment);
    const { heading, sentences } = describePracticeLine(text, game, analysis, {
      view: answerWith(game, askQuiz(quiz), move, { chance: quiz.top - 8 }),
      moment,
      line,
      isLast: false,
    });
    const words = sentences.join(" ").replaceAll("\u2060", "");

    expect(heading.replaceAll("\u2060", "")).toMatch(/^\d+(\.|…)\S+ is better$/);
    expect(words).toMatch(/gives you \d+%, and \d+(\.|…)\S+ gives you \d+%\.$|^.*After \S+ you’re|after both moves/);
    expect(words).not.toMatch(/You played|didn’t stop it|on the board/);
  }
});

test("says what the engine expects after the player's own move, and doesn't call that the better one", () => {
  const text = createText("en");
  const { game, analysis, moment, quiz } = puzzles.find(({ analysis: { level } }) => level === "plain");
  const [own] = playableMoves(quiz.fen);
  const answered = answerWith(game, askQuiz(quiz), own, { chance: quiz.top - 8 });

  const { heading, sentences } = describePracticeCard(text, game, analysis, {
    view: playFollowing(answered, false),
    moment,
  });

  expect(heading).toEqual(`${own.san} is good, but there’s better`);
  expect(sentences).toEqual([expect.stringMatching(/^The engine expects /)]);
});

test("shows the answer on the board, and the opponent's last move until then", () => {
  for (const { game, moment, quiz } of puzzles) {
    const view = askQuiz(quiz);
    const last = game.moves[moment.ply - 1];
    if (last)
      expect(Object.keys(describePuzzleBoard(view).marks)).toEqual([last.uci.slice(0, 2), last.uci.slice(2, 4)]);

    const [arrow] = describePuzzleBoard({ ...view, isShown: true }).arrows;
    expect(arrow.uci).toEqual(moment.reason.bestUci.slice(0, 4));
  }
});

test("says why a solution works, and only what's true on the board", () => {
  const text = createText("en");
  let explained = 0;
  for (const { game, analysis, moment, quiz } of puzzles) {
    if (moment.reason.kind.startsWith("misses") || analysis.level === "plain") continue;
    const move = new Chess(quiz.fen).move(quiz.answer);
    const answer = playableMoves(quiz.fen).find(({ san }) => san === quiz.answer);
    const view = answerWith(game, { ...askQuiz(quiz), quiz: { ...quiz, line: [] } }, answer, { chance: moment.before });
    const card = describePracticeCard(text, game, analysis, { view, moment, isDone: true });
    const solution = card.sentences.join(" ");

    expect(solution).toContain(`${quiz.played} left you at ${Math.round(moment.after)}%.`);
    expect(solution.includes("That takes their")).toBe(Boolean(move.captured));
    if (/isn’t possible any more|can’t win your \w+ any more/.test(solution)) {
      explained++;
      const isStillThere = new Chess(move.after)
        .moves({ verbose: true })
        .some(({ from, to }) => from + to === moment.reason.replyUci.slice(0, 4));
      expect(isStillThere).toBe(false);
    }
  }
  expect(explained).toBeGreaterThan(2);
});
