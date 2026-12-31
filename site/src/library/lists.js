import { SHORTEST_GAME } from "@insights/game.js";
import { gameKeyOf, keyOf } from "@/storage/saved.js";

export const isReadable = ({ moves }) => moves.length >= SHORTEST_GAME;

export function joinLists(known, latest) {
  if (!known?.games?.length) return latest;
  const newest = new Set(latest.games.map(gameKeyOf));
  const isJoined = latest.next === null || known.games.some((game) => newest.has(gameKeyOf(game)));
  if (!isJoined) return latest;
  const since = latest.since ?? known.since;
  if (latest.games.every((game, i) => known.games[i] && keyOf(known.games[i]) === keyOf(game))) {
    return { ...known, since };
  }
  const older = known.games.filter((game) => !newest.has(gameKeyOf(game)));
  return { games: [...latest.games, ...older].toSorted((a, b) => b.playedAt - a.playedAt), next: known.next, since };
}

const oldestRead = ({ next }) => next ?? -Infinity;
export const withOlderSaved = (list, saved) =>
  saved?.games && oldestRead(saved) < oldestRead(list) ? joinLists(saved, list) : list;

const LONGEST_DELAY_MS = 24 * 60 * 60_000;
export const mayBeLate = ({ playedAt }) => Math.abs(Date.now() - playedAt) < LONGEST_DELAY_MS;

export function lateGames({ games = [], handed = [] }) {
  const listed = new Set(games.map(gameKeyOf));
  return handed.filter((game) => mayBeLate(game) && !listed.has(gameKeyOf(game)));
}

const allGames = (lists) => Object.values(lists).flatMap((list) => [...lateGames(list), ...(list.games ?? [])]);
export const isListed = (lists, game) =>
  allGames(lists).some((other) => other.id === game.id && keyOf(other) === keyOf(game));

export function horizonOf(lists) {
  const unfinished = Object.values(lists).filter(({ games, next }) => games?.length && next);
  return Math.max(-Infinity, ...unfinished.map(({ games }) => games.at(-1).playedAt));
}

export function shownGames(lists) {
  const horizon = horizonOf(lists);
  return allGames(lists)
    .filter(({ playedAt }) => playedAt >= horizon)
    .toSorted((a, b) => b.playedAt - a.playedAt);
}

export const hasOlder = (lists) => Object.values(lists).some(({ next }) => next);

const readUpTo = ({ games, next }) => games.at(-1)?.playedAt ?? next;

export const leastReadPlayer = (players, lists) =>
  players.filter(([site]) => lists[site]?.next).toSorted(([a], [b]) => readUpTo(lists[b]) - readUpTo(lists[a]))[0];
