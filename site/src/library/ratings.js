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
const SHOWN = 30;
const SCORES = { won: 1, drew: 0.5, lost: 0 };
const MONTH_MS = 30 * 24 * 60 * 60_000;

const expected = (you, them) => 1 / (1 + 10 ** ((them - you) / 400));
const middleOf = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

export const normalChange = (site, count) => NORMAL_STEP[site] * Math.sqrt(count);
export const roundedChange = (site, count) => Math.round(normalChange(site, count) / ROUNDED_TO) * ROUNDED_TO;

const isRated = ({ rated, timeControl, players }) => rated && timeControl && players.you.rating;

export function ratingsIn(games, history = {}) {
  const kinds = Map.groupBy(games.filter(isRated), (game) => `${game.site}-${speedOf(game.site, game.timeControl)}`);
  return Array.from(kinds, ([key, played]) => {
    const [site, speed] = key.split("-");
    const known = history[site]?.[speed];
    const all = site === "chesscom" && known ? fromHistory(known.points, played) : fromGames(site, played.toReversed());
    return { key, site, speed, known, read: played, games: all.slice(-SHOWN) };
  }).filter((rating) => rating.games.length > 1);
}

function fromHistory(points, played) {
  const read = new Map(played.map((game) => [game.id, game]));
  return points.slice(1).map(({ id, at, rating, result, them }, i) => ({
    at,
    result,
    them,
    before: points[i].rating,
    after: rating,
    game: read.get(id) ?? null,
  }));
}

function fromGames(site, played) {
  return played.map((game, i) => {
    const { you, opponent } = game.players;
    const details = { at: game.playedAt, result: game.result, them: opponent.rating, game };
    if (site === "lichess") return { ...details, before: you.rating, after: you.rating + (game.change ?? 0) };
    return { ...details, before: played[i - 1]?.players.you.rating ?? beforeFirst(game), after: you.rating };
  });
}

function beforeFirst({ result, players: { you, opponent } }) {
  const change = USUAL_STAKE * (SCORES[result] - expected(you.rating, opponent.rating ?? you.rating));
  return Math.round(you.rating - change);
}

export function replayRating(games, scoreOf) {
  const decided = games.filter(({ result }) => result !== "drew").map(({ before, after }) => Math.abs(after - before));
  const stake = decided.length > 0 ? middleOf(decided) * 2 : USUAL_STAKE;
  let ahead = 0;
  return games.map((item) => {
    const them = item.them ?? item.before;
    const extra = scoreOf(item) - SCORES[item.result];
    ahead += stake * (extra - (expected(item.before + ahead, them) - expected(item.before, them)));
    return item.after + ahead;
  });
}

export const gotAway = (analysis) => WINNING.includes(analysis?.story.headline?.kind);
export const wasSaved = (analysis) => LOSING.includes(analysis?.story.headline?.kind);
export const changeOf = ({ games }) => games.at(-1).after - games[0].before;

const storyIn = (game, storyOf) => (game ? storyOf(game) : null);

export const ratingIfHeld = (games, storyOf) =>
  replayRating(games, ({ game, result }) => (gotAway(storyIn(game, storyOf)) ? 1 : SCORES[result]));

export const findHeld = (games, storyOf) => games.filter(({ game }) => gotAway(storyIn(game, storyOf)));

export function pointsByPattern(ratings, storyOf) {
  const points = new Map();
  for (const { games } of ratings) {
    const lost = games.filter(({ game, result }) => result === "lost" && storyIn(game, storyOf));
    for (const [pattern, ofPattern] of Map.groupBy(lost, ({ game }) => patternOf(storyOf(game)))) {
      const back = new Set(ofPattern);
      const replayed = replayRating(games, (item) =>
        back.has(item) ? costOf(storyOf(item.game)) / 100 : SCORES[item.result],
      );
      points.set(pattern, (points.get(pattern) ?? 0) + replayed.at(-1) - games.at(-1).after);
    }
  }
  return points;
}

export function findMilestone({ games, known }) {
  if (!known) return null;
  const highest = games.reduce((best, item) => (item.after > best.after ? item : best));
  const earlier = known.points.filter(({ at }) => at < highest.at);
  const since = earlier.findLast(({ rating }) => rating >= highest.after);
  const from = since?.at ?? earlier[0]?.at;
  if (highest.result !== "won" || !from || highest.at - from < MONTH_MS) return null;
  return { game: highest.game, isNow: highest === games.at(-1), rating: highest.after, since: since?.at ?? null };
}
