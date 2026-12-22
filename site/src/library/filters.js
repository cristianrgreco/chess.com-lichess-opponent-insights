import { speedOf } from "@insights/clocks.js";
import { costOf, patternOf } from "@/library/patterns.js";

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
export const readChosen = (query) =>
  Object.fromEntries([...FILTERS, "pattern", "sort"].map((name) => [name, query.get(name)]));

const matches = (game, chosen, except) =>
  FILTERS.every((filter) => filter === except || !chosen[filter] || READERS[filter](game) === chosen[filter]);

export function choicesOf(games, chosen, filter) {
  const rest = games.filter((game) => matches(game, chosen, filter));
  const present = new Set(games.map(READERS[filter]));
  return ORDERS[filter]
    .filter((value) => present.has(value))
    .map((value) => ({ value, count: rest.filter((game) => READERS[filter](game) === value).length }));
}

export function applyFilters(games, chosen, storyOf) {
  const shown = games.filter((game) => {
    if (!matches(game, chosen)) return false;
    return !chosen.pattern || (storyOf(game) && patternOf(storyOf(game)) === chosen.pattern);
  });
  if (chosen.sort !== "lessons") return shown;
  const cost = (game) => (storyOf(game) ? costOf(storyOf(game)) : -1);
  return shown.toSorted((a, b) => cost(b) - cost(a));
}
