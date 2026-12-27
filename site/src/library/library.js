import { readInBackground, startBatch, stopReading } from "@/library/background-reading.js";
import { hasOlder, joinLists, leastReadPlayer, shownGames } from "@/library/lists.js";
import { problemOf, readGames } from "@/library/sites.js";
import { emptyLibrary, getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readList, readStory, saveList } from "@/storage/saved.js";
import { countUse, reportPlayer, reportProblem } from "@/usage/usage.js";

const PAGE = 30;
const MOST_SAVED = 300;
const FRESH_MS = 60_000;

const checkedAt = new Map();

const nameOf = ([site, username]) => `${site}/${username.toLowerCase()}`;
const isStill = (player) => getLibrary().players.some((other) => nameOf(other) === nameOf(player));

async function readStories(games) {
  const unknown = games.filter((game) => !getLibrary().stories.has(keyOf(game)));
  const saved = await Promise.all(unknown.map(async (game) => [keyOf(game), await readStory(game)]));
  return saved.filter(([, story]) => story);
}

const withStories = (stories) => new Map([...getLibrary().stories, ...stories]);
const withList = (site, changes) => {
  const { lists } = getLibrary();
  return { ...lists, [site]: { ...lists[site], ...changes } };
};

const isMissing = ([site]) => !getLibrary().lists[site]?.games;

async function showSaved(players) {
  const missing = players.filter(isMissing);
  const lists = await Promise.all(missing.map(async ([site, username]) => [site, await readList(site, username)]));
  const saved = lists.filter(([, list]) => list);
  const stories = await readStories(saved.flatMap(([, { games }]) => games));
  if (getLibrary().players !== players) return;
  updateLibrary({
    lists: { ...getLibrary().lists, ...Object.fromEntries(saved.filter(isMissing)) },
    stories: withStories(stories),
    areStoriesReady: true,
  });
}

async function addGames(player, found, join) {
  const [site, username] = player;
  const stories = await readStories(found.games);
  if (!isStill(player)) return;
  const { games, next, since } = join(getLibrary().lists[site], found);
  updateLibrary({ lists: withList(site, { games, next, since, problem: null }), stories: withStories(stories) });
  readInBackground();
  await saveList(site, username, {
    games: games.slice(0, MOST_SAVED),
    next: games.length > MOST_SAVED ? games[MOST_SAVED - 1].playedAt : next,
    since,
  });
}

const addOlder = (known, { games, next }) => ({ ...known, games: [...known.games, ...games], next });

async function check(player) {
  const [site, username] = player;
  const { games = [], since } = getLibrary().lists[site] ?? {};
  try {
    const latest = await readGames({ site, username, most: PAGE, since: games.length > 0 ? since : undefined });
    if (!isStill(player)) return;
    checkedAt.set(nameOf(player), Date.now());
    await addGames(player, latest, joinLists);
    if (latest.games.length > 0) reportPlayer(latest.games[0]);
  } catch (err) {
    console.log(`Couldn't read the games from ${site}`, err);
    const problem = problemOf(err);
    reportProblem(problem, { site, err });
    if (isStill(player)) updateLibrary({ lists: withList(site, { problem }) });
  }
}

const isFresh = (player) => Date.now() - (checkedAt.get(nameOf(player)) ?? 0) < FRESH_MS;

const playersOf = (usernames) => Object.entries(usernames).filter(([, username]) => username);

function changePlayers(players) {
  if (players.map(nameOf).join() === getLibrary().players.map(nameOf).join()) return;
  stopReading();
  emptyLibrary(players);
}

export async function openLibrary(usernames) {
  changePlayers(playersOf(usernames));
  const { players, isChecking } = getLibrary();
  if (isChecking || players.length === 0) return;
  const isStillOpen = () => getLibrary().players === players;
  const setAsking = (sites) => isStillOpen() && updateLibrary({ asking: new Set(sites) });
  updateLibrary({ isChecking: true });
  await showSaved(players);
  readInBackground();
  const asked = players.filter((player) => !isFresh(player));
  setAsking(asked.map(([site]) => site));
  await Promise.all(
    asked.map(async (player) => {
      await check(player);
      setAsking([...getLibrary().asking].filter((site) => site !== player[0]));
    }),
  );
  if (isStillOpen()) updateLibrary({ isChecking: false });
}

export async function showSavedGames(usernames) {
  if (getLibrary().players.length > 0) return;
  const players = playersOf(usernames);
  updateLibrary({ players });
  await showSaved(players);
}

export function retry() {
  const { players } = getLibrary();
  players.forEach((player) => checkedAt.delete(nameOf(player)));
  openLibrary(Object.fromEntries(players));
}

export function forgetLibrary() {
  stopReading();
  checkedAt.clear();
  emptyLibrary();
}

export async function loadOlder() {
  countUse("loadOlder");
  const { players, isLoadingOlder } = getLibrary();
  if (isLoadingOlder) return;
  const isStillOpen = () => getLibrary().players === players;
  const countShown = () => shownGames(getLibrary().lists).length;
  updateLibrary({ isLoadingOlder: true, olderProblem: null });
  startBatch();
  const wanted = countShown() + PAGE / 2;
  let asked = null;
  try {
    while (hasOlder(getLibrary().lists) && countShown() < wanted) {
      const { lists } = getLibrary();
      const player = leastReadPlayer(players, lists);
      const [site, username] = player;
      asked = site;
      const older = await readGames({ site, username, most: PAGE, before: lists[site].next });
      if (!isStillOpen()) return;
      await addGames(player, older, addOlder);
    }
  } catch (err) {
    console.log("Couldn't read older games", err);
    if (asked) reportProblem(problemOf(err), { site: asked, err });
    if (isStillOpen()) updateLibrary({ olderProblem: problemOf(err, null) });
  } finally {
    if (isStillOpen()) updateLibrary({ isLoadingOlder: false });
  }
}
