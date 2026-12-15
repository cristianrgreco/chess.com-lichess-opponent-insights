import { clockTime, percent, secondsPerMove } from "@/shared/format.js";
import { t, tCount } from "@/shared/i18n.js";

const MIN_GAMES = 10;
const MIN_LOSSES = 10;
const MIN_GAMES_IN_AN_OPENING = 5;
const MIN_MOVES_IN_A_CLOCK_COLUMN = 15;
const NOTABLE_WIN_RATE_GAP = 0.15;
const LOWEST_STRONG_WIN_RATE = 0.55;
const HIGHEST_WEAK_WIN_RATE = 0.45;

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
  if (tilt) return insight("down", t("onTilt"), tCount("lostInARow", -streak));
  if (streak <= -2) return insight("down", t("outOfForm"), tCount("lostInARow", -streak));
  if (streak >= 3) return insight("up", t("inForm"), tCount("wonInARow", streak));
  return null;
}

function findRating({ rating, peak, draw, games }) {
  if (rating === null || peak === null) {
    return insight("note", t(draw / games < 0.1 ? "rarelyDraws" : "oftenDraws"), tCount("countOfGames", games, draw));
  }
  const gap = peak - rating;
  if (gap <= 20) return insight("up", t("atTheirBest"), t("bestRating", peak));
  if (gap < 100) return insight("note", t("closeToTheirBest"), t("belowPeak", gap));
  return insight("down", t("belowTheirBest"), t("belowPeak", gap));
}

function findOpening({ openings, winRate, games }) {
  const rate = (opening) => opening.win / opening.games;
  const common = openings.filter((opening) => opening.games >= MIN_GAMES_IN_AN_OPENING);
  if (!common.length) return null;

  const best = common.reduce((a, b) => (rate(b) > rate(a) ? b : a));
  if (rate(best) >= Math.max(winRate + NOTABLE_WIN_RATE_GAP, LOWEST_STRONG_WIN_RATE)) {
    return insight("up", t("strongOpening", best.name), tCount("wonOf", best.win, best.games));
  }
  const worst = common.reduce((a, b) => (rate(b) < rate(a) ? b : a));
  if (rate(worst) <= Math.min(winRate - NOTABLE_WIN_RATE_GAP, HIGHEST_WEAK_WIN_RATE)) {
    return insight("down", t("weakOpening", worst.name), tCount("wonOf", worst.win, worst.games));
  }
  return insight("note", common[0].name, tCount("inGames", games, common[0].games));
}

function findEnding({ losses, lose }) {
  if (lose < MIN_LOSSES) return null;
  const { mate, resign, time } = Object.fromEntries(losses.map(({ key, rate }) => [key, rate]));
  if (time >= 0.15) return insight("down", t("losesOnTime"), t("shareOfLosses", percent(time)));
  if (resign >= 0.5) return insight("note", t("resignsLostGames"), t("shareOfLosses", percent(resign)));
  if (mate >= 0.4) return insight("note", t("playsUntilMate"), t("shareOfLosses", percent(mate)));
  return null;
}

function findClock({ clock }) {
  const columns = clock?.columns.filter(({ moves }) => moves >= MIN_MOVES_IN_A_CLOCK_COLUMN) ?? [];
  if (!columns.length) return null;
  const slowest = columns.reduce((a, b) => (b.median > a.median ? b : a));
  return insight(
    "note",
    t("slowest", clockTime(slowest.from), clockTime(slowest.to)),
    t("eachMove", secondsPerMove(slowest.median)),
  );
}
