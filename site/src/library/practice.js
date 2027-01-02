import { turnOf } from "@/game/moments.js";
import { quizOf } from "@/game/quiz.js";
import { isReadable } from "@/library/lists.js";
import { countPatterns, patternOf } from "@/library/patterns.js";

export const SET_SIZE = 5;
export const RESULTS = { first: "first", later: "later", shown: "shown" };

const DAY = 86_400_000;
const DAYS_UNTIL_AGAIN = { [RESULTS.first]: 14, [RESULTS.later]: 1, [RESULTS.shown]: 1 };

export const practisedKeyOf = ({ site, id, side }, ply) => [site, id, side, ply].join("/");
export const isPuzzleOf = (key, game) => key.startsWith(practisedKeyOf(game, ""));
export const dayOf = (date = new Date()) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / DAY);

const madeFrom = new WeakMap();

function puzzleOf(game, storyOf, pattern) {
  const analysis = game.result === "won" ? null : storyOf(game);
  if (!analysis || (pattern && patternOf(game, analysis) !== pattern)) return null;
  const known = madeFrom.get(analysis);
  if (known?.game === game) return known.puzzle;
  const puzzle = makePuzzle(game, analysis);
  madeFrom.set(analysis, { game, puzzle });
  return puzzle;
}

function makePuzzle(game, analysis) {
  const moment = turnOf(analysis);
  const quiz = moment?.mine ? quizOf(game, analysis, moment) : null;
  return quiz?.answer ? { key: practisedKeyOf(game, moment.ply), game, analysis, moment, quiz } : null;
}

export const findPuzzles = (games, storyOf, pattern = null) =>
  games.map((game) => puzzleOf(game, storyOf, pattern)).filter(Boolean);
export const hasPuzzles = (games, storyOf) => games.some((game) => puzzleOf(game, storyOf));

export const mayFindMore = (games, storyOf) =>
  games.some((game) => game.result !== "won" && isReadable(game) && !storyOf(game));

const isDue = (entry, today) => today - entry.day >= DAYS_UNTIL_AGAIN[entry.result];

export function orderPuzzles(puzzles, practised, today = dayOf()) {
  const seen = puzzles.filter(({ key }) => practised[key]?.day !== undefined);
  const entryOf = ({ key }) => practised[key];
  const oldestFirst = (a, b) => entryOf(a).day - entryOf(b).day;
  const due = seen.filter((puzzle) => isDue(entryOf(puzzle), today)).toSorted(oldestFirst);
  return [
    ...due.filter((puzzle) => entryOf(puzzle).result !== RESULTS.first),
    ...puzzles.filter((puzzle) => !seen.includes(puzzle)),
    ...due.filter((puzzle) => entryOf(puzzle).result === RESULTS.first),
  ];
}

export const mayHaveWaiting = (games, storyOf, practised) =>
  mayFindMore(games, storyOf) || orderPuzzles(findPuzzles(games, storyOf), practised).length > 0;

export const countDue = (puzzles, practised, today = dayOf()) =>
  puzzles.filter(({ key }) => {
    const entry = practised[key];
    return entry?.day !== undefined && entry.result !== RESULTS.first && isDue(entry, today);
  }).length;

export function lessonOf(puzzles) {
  const [most] = countPatterns(puzzles.map(({ game, analysis }) => patternOf(game, analysis)));
  return most ?? null;
}
