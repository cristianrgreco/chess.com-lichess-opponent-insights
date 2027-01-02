import { applyFilters, changesOf, choicesOf, FILTERS } from "@/library/filters.js";
import { costOf, countMistakes, countPatterns, patternOf } from "@/library/patterns.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";

const minutes = (count) => ({ initial: count * 60, increment: 0 });
const GAMES = [
  { id: "a", site: "chesscom", result: "lost", ending: "time", timeControl: minutes(1) },
  { id: "b", site: "chesscom", result: "lost", ending: "resignation", timeControl: minutes(5) },
  { id: "c", site: "lichess", result: "won", ending: "time", timeControl: minutes(5) },
  { id: "d", site: "lichess", result: "drew", ending: "stalemate", timeControl: null },
];
const idsOf = (games) => games.map(({ id }) => id).join("");
const noStory = () => undefined;

test.each([
  [{}, "abcd"],
  [{ result: "lost" }, "ab"],
  [{ result: "lost", ending: "time" }, "a"],
  [{ site: "lichess", speed: "blitz" }, "c"],
  [{ speed: "untimed" }, "d"],
  [{ ending: "another" }, "d"],
  [{ result: "nonsense" }, ""],
])("filters games by %j", (chosen, expected) => {
  expect(idsOf(applyFilters(GAMES, chosen, noStory))).toEqual(expected);
});

test("counts each choice with the other filters on", () => {
  expect(choicesOf(GAMES, { result: "lost", site: "chesscom" }, "result", noStory)).toEqual([
    { value: "lost", count: 2 },
    { value: "won", count: 0 },
    { value: "drew", count: 0 },
  ]);
  expect(choicesOf(GAMES, { result: "lost" }, "ending", noStory)).toEqual([
    { value: "resignation", count: 1 },
    { value: "time", count: 1 },
    { value: "another", count: 0 },
  ]);
});

const named = (analyses) => analyses.map((analysis) => patternOf({ moves: [] }, analysis));
const story = (kind, reason, before = 80, after = 30) => ({
  story: { kind },
  chances: [50, 71],
  moments: reason ? [{ isTurn: true, before, after, reason: { kind: reason } }] : [],
});

test("sorts by how much the deciding move cost, and filters by pattern", () => {
  const stories = { a: story("lostEarly", "fork", 60, 35), b: story("thrownAway", "ignoredThreat", 95, 20) };
  const storyOf = ({ id }) => stories[id];

  expect(idsOf(applyFilters(GAMES, { result: "lost", sort: "lessons" }, storyOf))).toEqual("ba");
  expect(idsOf(applyFilters(GAMES, { pattern: "threat" }, storyOf))).toEqual("b");
  expect(costOf(story("outOfTimeAhead", null))).toEqual(71);
});

test("counts the games that each choice would list, with a pattern chosen too", () => {
  const stories = { a: story("lostEarly", "fork"), b: story("thrownAway", "ignoredThreat") };
  const storyOf = ({ id }) => stories[id];
  const chosen = { result: "lost", ending: null, pattern: "threat" };

  for (const filter of FILTERS) {
    for (const { value, count } of choicesOf(GAMES, chosen, filter, storyOf)) {
      const next = value === chosen[filter] ? chosen : { ...chosen, ...changesOf(filter, value) };
      expect({ filter, value, count }).toEqual({ filter, value, count: applyFilters(GAMES, next, storyOf).length });
    }
  }
  expect(choicesOf(GAMES, chosen, "result", storyOf)).toEqual([
    { value: "lost", count: 1 },
    { value: "won", count: 1 },
    { value: "drew", count: 1 },
  ]);
  expect(choicesOf(GAMES, chosen, "ending", storyOf)).toContainEqual({ value: "time", count: 0 });
});

test("lists the most frequent pattern first, and what has no pattern last", () => {
  const analyses = [
    story("lostEarly", "better"),
    story("lostEarly", "better"),
    story("lostEarly", "better"),
    story("thrownAway", "pieceLeft"),
    story("lostEarly", "ignoredThreat"),
    story("lostEarly", "ignoredMaterialThreat"),
  ];

  expect(countPatterns(named(analyses))).toEqual([
    { pattern: "threat", count: 2 },
    { pattern: "betterMove", count: 3 },
  ]);
});

test("still counts the chosen pattern when the other filters leave one game with it, or none", () => {
  const analyses = [story("lostEarly", "ignoredThreat")];

  expect(countPatterns(named(analyses))).toEqual([]);
  expect(countPatterns(named(analyses), "threat")).toEqual([{ pattern: "threat", count: 1 }]);
  expect(countPatterns([], "threat")).toEqual([{ pattern: "threat", count: 0 }]);
});

test("names a pattern for every recorded loss, in every language", async () => {
  const lost = readableGames().filter(({ result }) => result === "lost");
  const analysed = await Promise.all(lost.map(({ id }) => analyseRecorded(id, { onlyTheStory: true })));
  const patterns = analysed.map(({ game, analysis }) => patternOf(game, analysis));

  for (const code of Object.keys(LANGUAGES)) {
    for (const pattern of patterns) expect(createText(code).has(`pattern_${pattern}`)).toBe(true);
  }
  expect(patterns.filter((pattern) => pattern === "betterMove").length).toBeLessThan(patterns.length / 4);
}, 60_000);

test("counts mistakes that happened once only when none happened twice", () => {
  const [threat, danger] = ["ignoredThreat", "pieceLeft"].map((reason) => story("lostEarly", reason));

  expect(countMistakes(named([threat, danger, threat]))).toEqual([{ pattern: "threat", count: 2 }]);
  expect(countMistakes(named([threat, danger]))).toEqual([
    { pattern: "threat", count: 1 },
    { pattern: "danger", count: 1 },
  ]);
  expect(countMistakes(named([threat]), "danger")).toEqual([
    { pattern: "threat", count: 1 },
    { pattern: "danger", count: 0 },
  ]);
});
