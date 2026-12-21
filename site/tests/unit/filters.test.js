import { analyseGame } from "@insights/analysis.js";
import { applyFilters, choicesOf } from "@/game/filters.js";
import { costOf, countPatterns, patternOf } from "@/game/patterns.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { readAnswers, readGames, toGame } from "../../../insights/tests/support/games.js";
import { createRecordedEngine } from "../../../insights/tests/support/recorded-engine.js";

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
  expect(choicesOf(GAMES, { result: "lost", site: "chesscom" }, "result")).toEqual([
    { value: "lost", count: 2 },
    { value: "won", count: 0 },
    { value: "drew", count: 0 },
  ]);
  expect(choicesOf(GAMES, { result: "lost" }, "ending")).toEqual([
    { value: "resignation", count: 1 },
    { value: "time", count: 1 },
    { value: "another", count: 0 },
  ]);
});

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

test("lists the most frequent pattern first, and what has no pattern last", () => {
  const analyses = [
    story("lostEarly", "better"),
    story("lostEarly", "better"),
    story("lostEarly", "better"),
    story("thrownAway", "pieceLeft"),
    story("lostEarly", "ignoredThreat"),
    story("lostEarly", "ignoredMateThreat"),
  ];

  expect(countPatterns(analyses)).toEqual([
    { pattern: "threat", count: 2 },
    { pattern: "danger", count: 1 },
    { pattern: "betterMove", count: 3 },
  ]);
});

test("names a pattern for every recorded loss, in every language", async () => {
  const answers = readAnswers();
  const lost = readGames()
    .filter(({ recorded }) => recorded)
    .map((data) => ({ id: data.id, game: toGame(data) }))
    .filter(({ game }) => game.result === "lost" && game.moves.length >= 10);
  const patterns = await Promise.all(
    lost.map(async ({ id, game }) =>
      patternOf(await analyseGame(game, createRecordedEngine(game, answers[id]), { onlyTheStory: true })),
    ),
  );

  for (const code of Object.keys(LANGUAGES)) {
    for (const pattern of patterns) expect(createText(code).has(`pattern_${pattern}`)).toBe(true);
  }
  expect(patterns.filter((pattern) => pattern === "betterMove").length).toBeLessThan(patterns.length / 4);
}, 60_000);
