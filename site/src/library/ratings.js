import { speedOf } from "@insights/clocks.js";
import { costOf, patternOf } from "@/library/patterns.js";

const WINNING = [
  "winningUntil",
  "winningTwice",
  "aheadThenLost",
  "aheadThenLevel",
  "winUntil",
  "outOfTimeAhead",
  "resignedAhead",
  "winningDraw",
];
const LOSING = ["comeback", "losingButTheyRanOut"];
const USUAL_STAKE = 16;
const NORMAL_STEP = { chesscom: 10.6, lichess: 8.2 };
const ROUNDED_TO = 10;
const FEWEST = 10;
const SCORES = { won: 1, drew: 0.5, lost: 0 };
const MONTH_MS = 30 * 24 * 60 * 60_000;

const expected = (you, them) => 1 / (1 + 10 ** ((them - you) / 400));
const middleOf = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

export const normalChange = (site, count) => NORMAL_STEP[site] * Math.sqrt(count);
export const roundedChange = (site, count) => Math.round(normalChange(site, count) / ROUNDED_TO) * ROUNDED_TO;

export const ratingKeyOf = (game) => `${game.site} ${speedOf(game.site, game.timeControl)}`;
const isRated = ({ rated, timeControl, players }) => rated && timeControl && players.you.rating;

export function ratingsIn(games) {
  const kinds = Map.groupBy(games.filter(isRated), ratingKeyOf);
  return Array.from(kinds, ([key, played]) => {
    const [site, speed] = key.split(" ");
    return { key, site, speed, games: withChanges(site, played.toReversed()) };
  }).filter((rating) => rating.games.length > 1);
}

function withChanges(site, played) {
  if (site === "lichess") {
    return played.map((game) => ({
      game,
      before: game.players.you.rating,
      after: game.players.you.rating + (game.change ?? 0),
    }));
  }
  return played.map((game, i) => ({
    game,
    before: played[i - 1]?.players.you.rating ?? beforeFirst(game),
    after: game.players.you.rating,
  }));
}

function beforeFirst({ result, players: { you, opponent } }) {
  const change = USUAL_STAKE * (SCORES[result] - expected(you.rating, opponent.rating ?? you.rating));
  return Math.round(you.rating - change);
}

export function replayRating(games, scoreOf) {
  const decided = games
    .filter(({ game }) => game.result !== "drew")
    .map(({ before, after }) => Math.abs(after - before));
  const stake = decided.length > 0 ? middleOf(decided) * 2 : USUAL_STAKE;
  let ahead = 0;
  return games.map(({ game, before, after }) => {
    const them = game.players.opponent.rating ?? before;
    const extra = scoreOf(game) - SCORES[game.result];
    ahead += stake * (extra - (expected(before + ahead, them) - expected(before, them)));
    return after + ahead;
  });
}

export const gotAway = (analysis) => WINNING.includes(analysis?.story.headline?.kind);
export const wasSaved = (analysis) => LOSING.includes(analysis?.story.headline?.kind);

export const ratingIfHeld = (games, storyOf) =>
  replayRating(games, (game) => (gotAway(storyOf(game)) ? 1 : SCORES[game.result]));

export function findHeld(games, storyOf) {
  const held = games.map(({ game }) => game).filter((game) => gotAway(storyOf(game)));
  const now = games.at(-1).after;
  const totals = held.map((_, i) => {
    const won = new Set(held.slice(0, i + 1));
    return Math.round(replayRating(games, (game) => (won.has(game) ? 1 : SCORES[game.result])).at(-1) - now);
  });
  return held.map((game, i) => ({ game, points: totals[i] - (totals[i - 1] ?? 0) }));
}

export function currentRatings(games) {
  const found = new Map();
  for (const rating of ratingsIn(games)) {
    if (rating.games.length >= FEWEST && !found.has(rating.site)) found.set(rating.site, rating);
  }
  return found;
}

export function pointsByPattern(games, storyOf) {
  const points = new Map();
  for (const rating of ratingsIn(games)) {
    const lost = rating.games.filter(({ game }) => game.result === "lost" && storyOf(game)).map(({ game }) => game);
    for (const [pattern, ofPattern] of Map.groupBy(lost, (game) => patternOf(storyOf(game)))) {
      const back = new Set(ofPattern);
      const replayed = replayRating(rating.games, (game) =>
        back.has(game) ? costOf(storyOf(game)) / 100 : SCORES[game.result],
      );
      points.set(pattern, (points.get(pattern) ?? 0) + replayed.at(-1) - rating.games.at(-1).after);
    }
  }
  return points;
}

export function findMilestone(games, history) {
  const highest = games.reduce((best, item) => (item.after > best.after ? item : best));
  const { playedAt } = highest.game;
  const earlier = history.filter(({ at }) => at < playedAt);
  const since = earlier.findLast(({ rating }) => rating >= highest.after);
  const from = since?.at ?? earlier[0]?.at;
  if (highest.game.result !== "won" || !from || playedAt - from < MONTH_MS) return null;
  return { game: highest.game, rating: highest.after, since: since?.at ?? null };
}
