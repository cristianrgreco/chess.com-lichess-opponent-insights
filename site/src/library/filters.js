import { speedOf } from "@insights/clocks.js";
import { isFact, isOneOf } from "@/library/level.js";
import { costOf, isPattern, patternOf } from "@/library/patterns.js";

const ENDINGS = ["checkmate", "resignation", "time"];
const SPEEDS = ["ultraBullet", "bullet", "blitz", "rapid", "classical"];

const READERS = {
  result: ({ result }) => result,
  ending: ({ ending }) => (ENDINGS.includes(ending) ? ending : "another"),
  site: ({ site }) => site,
  speed: ({ site, timeControl }) => speedOf(site, timeControl) ?? "untimed",
};
const ORDERS = {
  result: ["lost", "won", "drew"],
  ending: [...ENDINGS, "another"],
  site: ["chesscom", "lichess"],
  speed: [...SPEEDS, "untimed"],
};
export const FILTERS = Object.keys(READERS);
export const readPattern = (query) => (isPattern(query.get("pattern")) ? query.get("pattern") : null);
const readFact = (query) => (isFact(query.get("pattern")) ? query.get("pattern") : null);
const readKnown = (query, filter) => (ORDERS[filter].includes(query.get(filter)) ? query.get(filter) : null);
export const readReplayed = (query) => ({
  pattern: readPattern(query),
  site: readKnown(query, "site"),
  speed: readKnown(query, "speed"),
});
export const readChosen = (query) => ({
  ...Object.fromEntries([...FILTERS, "sort"].map((name) => [name, query.get(name)])),
  pattern: readPattern(query),
  fact: readFact(query),
});

const hasPattern = (game, story, pattern) => Boolean(story) && patternOf(game, story) === pattern;
const matches = (game, chosen, storyOf) =>
  FILTERS.every((filter) => !chosen[filter] || READERS[filter](game) === chosen[filter]) &&
  (!chosen.pattern || hasPattern(game, storyOf(game), chosen.pattern)) &&
  (!chosen.fact || isOneOf(chosen.fact, game, storyOf(game)));

export const changesOf = (filter, value) => ({
  [filter]: value,
  ...(filter === "result" && { ending: null, pattern: null }),
});

export function choicesOf(games, chosen, filter, storyOf) {
  const countWith = (value) => {
    const next = value === chosen[filter] ? chosen : { ...chosen, ...changesOf(filter, value) };
    return games.filter((game) => matches(game, next, storyOf)).length;
  };
  const present = new Set(games.map(READERS[filter]));
  return ORDERS[filter].filter((value) => present.has(value)).map((value) => ({ value, count: countWith(value) }));
}

export const gamesReplayed = (games, { site, speed }) => applyFilters(games, { site, speed });

export function applyFilters(games, chosen, storyOf) {
  const shown = games.filter((game) => matches(game, chosen, storyOf));
  if (chosen.sort !== "lessons") return shown;
  const cost = (game) => (storyOf(game) ? costOf(storyOf(game)) : -1);
  return shown.toSorted((a, b) => cost(b) - cost(a));
}
