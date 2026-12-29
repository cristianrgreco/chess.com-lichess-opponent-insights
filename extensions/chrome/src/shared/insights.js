import { clockTime, percent, secondsPerMove } from "@/shared/format.js";
import { t, tCount } from "@/shared/i18n.js";
import { UNKNOWN_OPENING } from "@/shared/opening-name.js";

const MIN_GAMES = 10;
const MIN_LOSSES = 10;
const MIN_GAMES_IN_AN_OPENING = 5;
const CLOSE_TO_PEAK = 100;
const FAR_BELOW_PEAK = 200;
const NOTABLE_WIN_RATE_GAP = 0.15;
const LOWEST_STRONG_WIN_RATE = 0.55;
const HIGHEST_WEAK_WIN_RATE = 0.45;
const NOTABLE_SHARE_OF_LOSSES_ON_TIME = { ultraBullet: 0.85, bullet: 0.6, blitz: 0.35, rapid: 0.2, classical: 0.2 };

const insight = (tone, text, detail) => ({ tone, text, detail });

export function findInsights(summary, gameType) {
  if (summary.games < MIN_GAMES) {
    return { rating: null, results: null, openings: null, endings: null, clock: null };
  }
  const rating = findRating(summary);
  return {
    rating,
    results: rating ?? findDraws(summary),
    openings: findOpening(summary),
    endings: findEnding(summary, gameType),
    clock: findClock(summary),
  };
}

function findDraws({ draw, games }) {
  return insight("note", t(draw / games < 0.1 ? "rarelyDraws" : "oftenDraws"), tCount("countOfGames", games, draw));
}

function findRating({ rating, peak }) {
  if (rating === null || peak === null) return null;
  const gap = peak - rating;
  if (gap <= 20) return insight("up", t("atTheirBest"), t("bestRating", peak));
  if (gap < CLOSE_TO_PEAK) return insight("note", t("closeToTheirBest"), t("belowPeak", gap));
  if (gap < FAR_BELOW_PEAK) return insight("note", t("belowTheirBest"), t("belowPeak", gap));
  return insight("down", t("wellBelowTheirBest"), t("belowPeak", gap));
}

function findOpening({ openings, winRate, games }) {
  const rate = (opening) => opening.win / opening.games;
  const common = openings.filter(({ games, name }) => games >= MIN_GAMES_IN_AN_OPENING && name !== UNKNOWN_OPENING);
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

function findEnding({ losses, lose }, gameType) {
  if (lose < MIN_LOSSES) return null;
  const { mate, resign, time } = Object.fromEntries(losses.map(({ key, rate }) => [key, rate]));
  if (time >= NOTABLE_SHARE_OF_LOSSES_ON_TIME[gameType]) {
    return insight("down", t("losesOnTime"), t("shareOfLosses", percent(time)));
  }
  if (resign > 0.5) return insight("note", t("resignsLostGames"), t("shareOfLosses", percent(resign)));
  if (mate >= 0.4) return insight("note", t("playsUntilMate"), t("shareOfLosses", percent(mate)));
  return null;
}

function findClock({ clock }) {
  const slowest = clock?.columns.find(({ isSlowest }) => isSlowest);
  if (!slowest?.enoughMoves) return null;
  return insight(
    "note",
    t("slowest", clockTime(slowest.from), clockTime(slowest.to)),
    t("eachMove", secondsPerMove(slowest.median)),
  );
}
