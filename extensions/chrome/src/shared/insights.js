import { clockTime, percent, secondsPerMove } from "@/shared/format.js";

const MIN_GAMES = 10;
const MIN_LOSSES = 10;
const MIN_GAMES_IN_AN_OPENING = 5;
const MIN_MOVES_IN_A_CLOCK_COLUMN = 15;
const NOTABLE_WIN_RATE_GAP = 0.15;
const LOWEST_STRONG_WIN_RATE = 0.55;
const HIGHEST_WEAK_WIN_RATE = 0.45;
const LONG_OPENING_NAME = 20;

const insight = (tone, text, detail) => ({ tone, text, detail });

export function findInsights(summary) {
  if (summary.games < MIN_GAMES) {
    return { form: null, results: null, openings: null, endings: null, clock: null };
  }
  return {
    form: findForm(summary),
    results: findRating(summary),
    openings: findOpening(summary),
    endings: findEnding(summary),
    clock: findClock(summary),
  };
}

function findForm({ streak, tilt }) {
  if (streak === null) return null;
  if (tilt) return insight("down", "On tilt", `lost the last ${-streak}`);
  if (streak <= -2) return insight("down", "Out of form", `lost the last ${-streak}`);
  if (streak >= 3) return insight("up", "In form", `won the last ${streak}`);
  return null;
}

function findRating({ rating, peak, draw, games }) {
  if (rating === null || peak === null) {
    return insight("note", draw / games < 0.1 ? "Rarely draws" : "Often draws", `${draw} of ${games} games`);
  }
  const gap = peak - rating;
  if (gap <= 20) return insight("up", "Playing at their best", `best ever ${peak}`);
  if (gap < 100) return insight("note", "Close to their best", `${gap} below peak`);
  return insight("down", "Well below their best", `${gap} below peak`);
}

function findOpening({ openings, winRate, games }) {
  const rate = (opening) => opening.win / opening.games;
  const common = openings.filter((opening) => opening.games >= MIN_GAMES_IN_AN_OPENING);
  if (!common.length) return null;

  const best = common.reduce((a, b) => (rate(b) > rate(a) ? b : a));
  if (rate(best) >= Math.max(winRate + NOTABLE_WIN_RATE_GAP, LOWEST_STRONG_WIN_RATE)) {
    return insight("up", named("Strong:", "Strong in the", best.label), `won ${best.win} of ${best.games}`);
  }
  const worst = common.reduce((a, b) => (rate(b) < rate(a) ? b : a));
  if (rate(worst) <= Math.min(winRate - NOTABLE_WIN_RATE_GAP, HIGHEST_WEAK_WIN_RATE)) {
    return insight("down", named("Weak:", "Struggles in the", worst.label), `won ${worst.win} of ${worst.games}`);
  }
  return insight("note", `Most often: ${common[0].label}`, `${common[0].games} of ${games} games`);
}

function named(short, long, label) {
  return `${label.length > LONG_OPENING_NAME ? short : long} ${label}`;
}

function findEnding({ losses, lose }) {
  if (lose < MIN_LOSSES) return null;
  const { mate, resign, time } = Object.fromEntries(losses.map(({ key, rate }) => [key, rate]));
  if (time >= 0.15) return insight("down", "Can be beaten on the clock", `${percent(time)} of losses`);
  if (resign >= 0.5) return insight("note", "Resigns most lost games", `${percent(resign)} of losses`);
  if (mate >= 0.4) return insight("note", "Often plays on until mate", `${percent(mate)} of losses`);
  return null;
}

function findClock({ clock }) {
  const columns = clock?.columns.filter(({ moves }) => moves >= MIN_MOVES_IN_A_CLOCK_COLUMN) ?? [];
  if (!columns.length) return null;
  const slowest = columns.reduce((a, b) => (b.median > a.median ? b : a));
  return insight(
    "note",
    `Slowest from ${clockTime(slowest.from)} to ${clockTime(slowest.to)}`,
    `${secondsPerMove(slowest.median)} a move`,
  );
}
