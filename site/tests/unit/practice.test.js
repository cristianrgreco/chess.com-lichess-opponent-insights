import { analyseGame } from "@insights/analysis.js";
import { patternOf } from "@/game/patterns.js";
import { chooseSet, findPuzzles, SET_SIZE } from "@/game/practice.js";
import { startPuzzle } from "@/game/puzzle.js";
import { describePracticeCard } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { readAnswers, readGames, toGame } from "../../../insights/tests/support/games.js";
import { createRecordedEngine } from "../../../insights/tests/support/recorded-engine.js";

const answers = readAnswers();
let games;
let stories;
let puzzles;

beforeAll(async () => {
  games = readGames()
    .filter(({ recorded, moves }) => recorded && moves.split(" ").length >= 10)
    .map(toGame);
  stories = new Map(
    await Promise.all(
      games.map(async (game) => [
        game.id,
        await analyseGame(game, createRecordedEngine(game, answers[game.id]), { onlyTheStory: true }),
      ]),
    ),
  );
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

test("can stick to one kind of mistake", () => {
  const threats = findPuzzles(games, ({ id }) => stories.get(id), "threat");

  expect(threats.length).toBeGreaterThan(1);
  expect(threats.every(({ analysis }) => patternOf(analysis) === "threat")).toBe(true);
});

test("offers new positions first, then the ones that were shown, and not the ones that were found", () => {
  const [first, second, third, ...rest] = puzzles;
  const practised = { [first.key]: "shown", [second.key]: "found" };

  expect(chooseSet(puzzles, practised).map(({ key }) => key)).toEqual(
    [third, ...rest].slice(0, SET_SIZE).map(({ key }) => key),
  );
  expect(chooseSet([first, second], practised)).toEqual([first]);
  expect(chooseSet([second], practised)).toEqual([]);
});

test("asks each question without giving the answer away, in every language", () => {
  for (const code of Object.keys(LANGUAGES)) {
    for (const { game, analysis, moment, quiz } of puzzles) {
      const view = startPuzzle(quiz);
      const card = describePracticeCard(createText(code), game, analysis, {
        view,
        moment,
        isSolved: false,
        isLast: false,
      });
      const words = card.sentences.join(" ").split(/[\s…\u2060:,.]+/);
      if (analysis.level !== "plain") expect(words, `${game.id} ${code}`).not.toContain(quiz.answer);
      expect(card.buttons.map(({ action }) => action)).toEqual(["showAnswer", "skip"]);
    }
  }
});
