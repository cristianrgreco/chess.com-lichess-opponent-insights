import { t } from "@/shared/i18n.js";
import { parseOpeningName, shortenVariationName } from "@/shared/opening-name.js";

export const RESULTS = ["win", "draw", "lose"];
export const RESULT_MESSAGES = { win: "won", draw: "drawn", lose: "lost" };
const MIN_GAMES_TO_BE_REGULAR = 3;
const MIN_ANALYSED_GAMES = 3;
const MIN_GAMES_FOR_A_SHARE = 10;
export const CLOCK_COLUMNS = 10;
export const USUAL_CLOCK_HEIGHTS = [0.15, 0.35, 0.6, 0.85, 0.95, 0.95, 0.85, 0.6, 0.35, 0.15];
export const CLOCK_SHADES = { slowest: 0.92, usual: 0.45, unsure: 0.16 };

const ENDINGS = [
  { key: "mate", label: t("checkmate"), rate: "mateRate" },
  { key: "resign", label: t("resignation"), rate: "resignRate" },
  { key: "time", label: t("onTime"), rate: "outOfTimeRate" },
];
const OTHER_ENDING = { key: "other", label: t("other") };
export const ENDING_NAMES = [...ENDINGS, OTHER_ENDING].map(({ key, label }) => ({ key, label }));
const CLOCK_STARTS = [15, 30, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600, 5400];
const MIN_MOVES_IN_A_CLOCK_COLUMN = 15;

export function summarise({ games, performance, latestPuzzleRating }) {
  const openings = summariseOpenings(games.openings);
  const [win, draw, lose] = RESULTS.map((result) => sum(openings.map((opening) => opening[result])));
  const total = win + draw + lose;

  return {
    games: total,
    win,
    draw,
    lose,
    winRate: total ? win / total : null,
    results: [win, draw, lose].flatMap((count, i) => Array(count).fill(RESULTS[i])),
    openings,
    wins: summariseEndings(games.stats.win, win),
    losses: summariseEndings(games.stats.lose, lose),
    clock: summariseClock(games.moveTimes),
    rating: floorOrNull(performance.currentRating),
    peak: floorOrNull(performance.highestRating),
    puzzles: latestPuzzleRating?.value ?? null,
    disconnects:
      performance.totalNumberOfGames >= MIN_GAMES_FOR_A_SHARE
        ? performance.totalNumberOfDisconnects / performance.totalNumberOfGames
        : null,
    accuracy: summariseAccuracy(games.accuracy),
    streak: summariseStreak(performance),
    tilt: performance.tilt === true,
  };
}

export function regularOpenings({ openings }) {
  const regulars = openings.filter(isRegular);
  return regulars.length ? regulars : openings.slice(0, 1);
}

export function pairEndings({ wins, losses }) {
  return wins
    .map((won, i) => ({ key: won.key, label: won.label, won, lost: losses[i] }))
    .filter(({ key, won, lost }) => key !== OTHER_ENDING.key || won.count > 0 || lost.count > 0);
}

function summariseOpenings(openings) {
  const byName = new Map();
  for (const { name, insights, variations } of openings) {
    const { family, line } = parseOpeningName(name);
    const { win, draw, lose } = insights.totals;
    const known = byName.get(family) ?? { games: 0, win: 0, draw: 0, lose: 0, variations: [] };
    const games = win + draw + lose;
    byName.set(family, {
      name: family,
      games: known.games + games,
      win: known.win + win,
      draw: known.draw + draw,
      lose: known.lose + lose,
      variations: [
        ...known.variations,
        ...(line ? [{ name: line, games }] : []),
        ...variations.map((variation) => ({ name: variation.name, games: variation.insights.numberOfGames })),
      ],
    });
  }
  return Array.from(byName.values(), (opening) => ({
    ...opening,
    variations: regularVariations(opening.variations),
  })).sort(byMostPlayed);
}

function regularVariations(variations) {
  const byName = Map.groupBy(variations, ({ name }) => shortenVariationName(name));
  return Array.from(byName, ([name, alike]) => ({ name, games: sum(alike.map(({ games }) => games)) }))
    .filter(isRegular)
    .sort(byMostPlayed);
}

function summariseAccuracy(accuracy) {
  return accuracy?.numberOfGames >= MIN_ANALYSED_GAMES
    ? { average: accuracy.average, games: accuracy.numberOfGames }
    : null;
}

function summariseEndings(rates, total) {
  const known = ENDINGS.map(({ key, label, rate }) => ({ key, label, rate: rates[rate] ?? 0 }));
  const otherRate = rates.mateRate == null ? 0 : Math.max(0, 1 - sum(known.map(({ rate }) => rate)));
  const endings = [...known, { ...OTHER_ENDING, rate: otherRate < 0.005 ? 0 : otherRate }];
  const counts = shareOut(
    endings.map(({ rate }) => rate),
    total,
  );
  return endings.map((ending, i) => ({ ...ending, count: counts[i] }));
}

function shareOut(rates, total) {
  const exact = rates.map((rate) => rate * total);
  const counts = exact.map((count) => Math.floor(count + 1e-9));
  const byRemainder = exact.map((count, i) => [count - counts[i], i]).sort(([a], [b]) => b - a);
  const missing = rates.some((rate) => rate > 0) ? total - sum(counts) : 0;
  for (const [, i] of byRemainder.slice(0, missing)) {
    counts[i]++;
  }
  return counts;
}

function summariseStreak({ currentWinningStreak, currentLosingStreak }) {
  if (currentWinningStreak == null || currentLosingStreak == null) {
    return null;
  }
  return currentLosingStreak > 0 ? -currentLosingStreak : currentWinningStreak;
}

function summariseClock(moveTimes) {
  const gamesByStart = Map.groupBy(
    moveTimes.filter((moves) => moves.length > 0),
    ([[firstTimeLeft]]) => nearestClockStart(firstTimeLeft),
  );
  if (gamesByStart.size === 0) {
    return null;
  }

  const [start, games] = Array.from(gamesByStart).reduce((most, entry) =>
    entry[1].length > most[1].length ? entry : most,
  );
  const thinkingTimes = Array.from({ length: CLOCK_COLUMNS }, () => []);
  for (const [timeLeft, timeTaken] of games.flat()) {
    const column = Math.floor(((start - timeLeft) / start) * CLOCK_COLUMNS);
    thinkingTimes[Math.max(0, Math.min(CLOCK_COLUMNS - 1, column))].push(timeTaken);
  }

  const columns = thinkingTimes.map((times, i) => ({
    from: start - (i * start) / CLOCK_COLUMNS,
    to: start - ((i + 1) * start) / CLOCK_COLUMNS,
    moves: times.length,
    median: median(times),
    enoughMoves: times.length >= MIN_MOVES_IN_A_CLOCK_COLUMN,
  }));
  return { start, columns: compareWithSlowest(columns) };
}

function compareWithSlowest(columns) {
  const wellKnown = columns.filter(({ enoughMoves }) => enoughMoves);
  const slowest = (wellKnown.length ? wellKnown : columns).reduce((a, b) => (b.median > a.median ? b : a));
  return columns.map((column) => {
    const isSlowest = column === slowest;
    return {
      ...column,
      isSlowest,
      height: slowest.median ? Math.min(1, column.median / slowest.median) : 0,
      shade: CLOCK_SHADES[!column.enoughMoves ? "unsure" : isSlowest ? "slowest" : "usual"],
    };
  });
}

function nearestClockStart(timeLeft) {
  const distance = (start) => Math.abs(Math.log(Math.max(timeLeft, 1) / start));
  return CLOCK_STARTS.reduce((nearest, start) => (distance(start) < distance(nearest) ? start : nearest));
}

const isRegular = ({ games }) => games >= MIN_GAMES_TO_BE_REGULAR;

const byMostPlayed = (a, b) => b.games - a.games;

const sum = (values) => values.reduce((total, value) => total + value, 0);

const floorOrNull = (value) => (value == null ? null : Math.floor(value));

const median = (values) => (values.length ? values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] : null);
