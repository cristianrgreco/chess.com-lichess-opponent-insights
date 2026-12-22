import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine, readingCapacity } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { keyOf, readAnalysis, readList, readStory, saveAnswers, saveList, saveStory } from "@/storage/saved.js";
import { readGames, SiteError } from "@/library/sites.js";
import { countUse, reportPlayer } from "@/usage/usage.js";

const PAGE = 30;
const MOST_SAVED = 300;
const FRESH_MS = 60_000;
const SHORTEST_GAME = 10;

const EMPTY = {
  players: [],
  lists: {},
  stories: new Map(),
  areStoriesReady: false,
  isChecking: false,
  isLoadingOlder: false,
  olderProblem: null,
  beingRead: new Set(),
  hasFailed: false,
};
let state = { ...EMPTY };
let reading = null;
let holds = 0;
const checkedAt = new Map();
const listeners = new Set();

function update(changes) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}

export const getLibrary = () => state;
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const nameOf = ([site, username]) => `${site}/${username.toLowerCase()}`;
const isStill = (player) => state.players.some((other) => nameOf(other) === nameOf(player));
const setList = (site, changes) => update({ lists: { ...state.lists, [site]: { ...state.lists[site], ...changes } } });

export function joinLists(known, latest) {
  if (!known?.games?.length) return latest;
  const newest = new Set(latest.games.map(keyOf));
  const isJoined = latest.next === null || known.games.some((game) => newest.has(keyOf(game)));
  if (!isJoined) return latest;
  if (latest.games.every((game, i) => known.games[i] && keyOf(known.games[i]) === keyOf(game))) return known;
  const older = known.games.filter((game) => !newest.has(keyOf(game)));
  return { games: [...latest.games, ...older].toSorted((a, b) => b.playedAt - a.playedAt), next: known.next };
}

async function changeList(player, { games, next }) {
  const [site, username] = player;
  if (state.lists[site]?.games !== games) setList(site, { games, next, problem: null });
  else setList(site, { next, problem: null });
  await saveList(site, username, {
    games: games.slice(0, MOST_SAVED),
    next: games.length > MOST_SAVED ? games[MOST_SAVED - 1].playedAt : next,
  });
}

async function readSavedList(player) {
  const [site, username] = player;
  if (state.lists[site]?.games) return;
  const saved = await readList(site, username);
  if (saved && isStill(player)) setList(site, saved);
}

async function check(player) {
  const [site, username] = player;
  await readSavedList(player);
  await readSavedStories();
  if (Date.now() - (checkedAt.get(nameOf(player)) ?? 0) < FRESH_MS) return;
  try {
    const latest = await readGames({ site, username, most: PAGE });
    if (!isStill(player)) return;
    checkedAt.set(nameOf(player), Date.now());
    await changeList(player, joinLists(state.lists[site], latest));
    if (latest.games.length > 0) reportPlayer(latest.games[0]);
  } catch (err) {
    console.log(`Couldn't read the games from ${site}`, err);
    const problem = err instanceof SiteError ? err.problem : "unknown";
    countUse(`problem_${problem}`);
    if (isStill(player)) setList(site, { problem });
  }
}

export async function openLibrary(usernames) {
  const players = Object.entries(usernames).filter(([, username]) => username);
  if (players.map(nameOf).join() !== state.players.map(nameOf).join()) {
    stopReading();
    update({ ...EMPTY, players });
  }
  if (state.isChecking || players.length === 0) return;
  const { players: checked } = state;
  update({ isChecking: true });
  await Promise.all(
    players.map(async (player) => {
      await check(player);
      if (isStill(player)) await readSavedStories();
    }),
  );
  if (state.players !== checked) return;
  update({ isChecking: false });
  readInBackground();
}

export async function showSavedGames(usernames) {
  if (state.players.length > 0) return;
  const players = Object.entries(usernames).filter(([, username]) => username);
  update({ players });
  await Promise.all(players.map(readSavedList));
  await readSavedStories();
}

export function retry() {
  const { players } = state;
  players.forEach((player) => checkedAt.delete(nameOf(player)));
  openLibrary(Object.fromEntries(players));
}

export function forgetLibrary() {
  stopReading();
  checkedAt.clear();
  update({ ...EMPTY });
}

export const isReadable = ({ moves }) => moves.length >= SHORTEST_GAME;
const allGames = () => Object.values(state.lists).flatMap(({ games }) => games ?? []);

async function readSavedStories() {
  const unknown = allGames().filter((game) => !state.stories.has(keyOf(game)));
  const saved = await Promise.all(unknown.map(async (game) => [keyOf(game), await readStory(game)]));
  update({ stories: new Map([...state.stories, ...saved.filter(([, story]) => story)]), areStoriesReady: true });
}

export function horizonOf(lists) {
  const unfinished = Object.values(lists).filter(({ games, next }) => games?.length && next);
  return Math.max(-Infinity, ...unfinished.map(({ games }) => games.at(-1).playedAt));
}

export const shownGames = (lists) => {
  const horizon = horizonOf(lists);
  return Object.values(lists)
    .flatMap(({ games }) => games ?? [])
    .filter(({ playedAt }) => playedAt >= horizon)
    .toSorted((a, b) => b.playedAt - a.playedAt);
};

export const hasOlder = (lists) => Object.values(lists).some(({ next }) => next);

const readUpTo = ({ games, next }) => games.at(-1)?.playedAt ?? next;
const leastReadPlayer = () =>
  state.players
    .filter(([site]) => state.lists[site]?.next)
    .toSorted(([a], [b]) => readUpTo(state.lists[b]) - readUpTo(state.lists[a]))[0];

export async function loadOlder() {
  countUse("loadOlder");
  if (state.isLoadingOlder) return;
  const { players } = state;
  const isStillOpen = () => state.players === players;
  update({ isLoadingOlder: true, olderProblem: null });
  const wanted = shownGames(state.lists).length + PAGE / 2;
  try {
    while (hasOlder(state.lists) && shownGames(state.lists).length < wanted) {
      const player = leastReadPlayer();
      const [site, username] = player;
      const { games, next } = state.lists[site];
      const older = await readGames({ site, username, most: PAGE, before: next });
      if (!isStillOpen()) return;
      await changeList(player, { games: [...games, ...older.games], next: older.next });
    }
  } catch (err) {
    console.log("Couldn't read older games", err);
    if (isStillOpen() && err instanceof SiteError) update({ olderProblem: err.problem });
  } finally {
    if (isStillOpen()) update({ isLoadingOlder: false });
  }
  await readSavedStories();
  readInBackground();
}

const lostFirst = (a, b) => (b.result === "lost") - (a.result === "lost") || b.playedAt - a.playedAt;
const nextToRead = () =>
  shownGames(state.lists)
    .filter((game) => isReadable(game) && !state.stories.has(keyOf(game)) && !state.beingRead.has(keyOf(game)))
    .toSorted(lostFirst)[0];

const untilStopped = (signal) =>
  new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));

async function readOne(game, engine) {
  const saved = (await readStory(game)) ?? (await readAnalysis(game));
  if (saved) return saved;
  const remembering = createRememberingEngine(engine);
  const story = await analyseGame(game, remembering, { onlyTheStory: true });
  await saveAnswers(game, remembering.answers);
  return story;
}

async function readUnread(signal) {
  const { workers, games } = readingCapacity();
  const engine = createBrowserEngine({ size: workers });
  const stopped = untilStopped(signal);
  stopped.catch(() => engine.stop());
  const readLoop = async () => {
    for (let game = nextToRead(); game; game = nextToRead()) {
      const key = keyOf(game);
      update({ beingRead: new Set(state.beingRead).add(key) });
      try {
        const story = await Promise.race([readOne(game, engine), stopped]);
        await saveStory(game, story);
        update({ stories: new Map(state.stories).set(key, story) });
      } finally {
        const rest = new Set(state.beingRead);
        rest.delete(key);
        update({ beingRead: rest });
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: games }, readLoop));
  } finally {
    engine.stop();
  }
}

const mayRead = () => holds === 0 && !state.hasFailed && document.visibilityState === "visible";

async function readInBackground() {
  if (reading || !mayRead() || !nextToRead()) return;
  const controller = new AbortController();
  reading = controller;
  try {
    const { signal } = controller;
    if (navigator.locks) await navigator.locks.request("reading", { signal }, () => readUnread(signal));
    else await readUnread(signal);
  } catch (err) {
    if (!controller.signal.aborted) {
      console.error("Couldn't read the games", err);
      update({ hasFailed: true });
    }
  } finally {
    if (reading === controller) reading = null;
  }
}

function stopReading() {
  reading?.abort();
  reading = null;
}

export function holdReading() {
  holds++;
  stopReading();
  let isHeld = true;
  return () => {
    if (!isHeld) return;
    isHeld = false;
    holds--;
    readInBackground();
  };
}

document.addEventListener("visibilitychange", () => (mayRead() ? readInBackground() : stopReading()));
