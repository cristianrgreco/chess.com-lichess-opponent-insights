import { readInBackground, stopReading } from "@/library/background-reading.js";
import { allGames, hasOlder, joinLists, leastReadPlayer, shownGames } from "@/library/lists.js";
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

function setList(site, changes) {
  const { lists } = getLibrary();
  updateLibrary({ lists: { ...lists, [site]: { ...lists[site], ...changes } } });
}

async function changeList(player, { games, next }) {
  const [site, username] = player;
  setList(site, { games, next, problem: null });
  await saveList(site, username, {
    games: games.slice(0, MOST_SAVED),
    next: games.length > MOST_SAVED ? games[MOST_SAVED - 1].playedAt : next,
  });
}

async function readSavedList(player) {
  const [site, username] = player;
  if (getLibrary().lists[site]?.games) return;
  const saved = await readList(site, username);
  if (saved && isStill(player)) setList(site, saved);
}

async function readSavedStories() {
  const { lists, stories } = getLibrary();
  const unknown = allGames(lists).filter((game) => !stories.has(keyOf(game)));
  const saved = await Promise.all(unknown.map(async (game) => [keyOf(game), await readStory(game)]));
  updateLibrary({
    stories: new Map([...getLibrary().stories, ...saved.filter(([, story]) => story)]),
    areStoriesReady: true,
  });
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
    await changeList(player, joinLists(getLibrary().lists[site], latest));
    if (latest.games.length > 0) reportPlayer(latest.games[0]);
  } catch (err) {
    console.log(`Couldn't read the games from ${site}`, err);
    const problem = problemOf(err);
    reportProblem(problem, { site, err });
    if (isStill(player)) setList(site, { problem });
  }
}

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
  updateLibrary({ isChecking: true });
  await Promise.all(
    players.map(async (player) => {
      await check(player);
      if (isStill(player)) await readSavedStories();
    }),
  );
  if (getLibrary().players !== players) return;
  updateLibrary({ isChecking: false });
  readInBackground();
}

export async function showSavedGames(usernames) {
  if (getLibrary().players.length > 0) return;
  const players = playersOf(usernames);
  updateLibrary({ players });
  await Promise.all(players.map(readSavedList));
  await readSavedStories();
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
  const wanted = countShown() + PAGE / 2;
  let asked = null;
  try {
    while (hasOlder(getLibrary().lists) && countShown() < wanted) {
      const { lists } = getLibrary();
      const player = leastReadPlayer(players, lists);
      const [site, username] = player;
      const { games, next } = lists[site];
      asked = site;
      const older = await readGames({ site, username, most: PAGE, before: next });
      if (!isStillOpen()) return;
      await changeList(player, { games: [...games, ...older.games], next: older.next });
    }
  } catch (err) {
    console.log("Couldn't read older games", err);
    if (asked) reportProblem(problemOf(err), { site: asked, err });
    if (isStillOpen()) updateLibrary({ olderProblem: problemOf(err, null) });
  } finally {
    if (isStillOpen()) updateLibrary({ isLoadingOlder: false });
  }
  await readSavedStories();
  readInBackground();
}
