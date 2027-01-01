import { prepareStockfish } from "@/engine/stockfish-files.js";
import { readInBackground, startBatch, stopReading } from "@/library/background-reading.js";
import { isConnectionFast } from "@/library/connection.js";
import { hasOlder, joinLists, leastReadPlayer, mayBeLate, shownGames, withOlderSaved } from "@/library/lists.js";
import { FRESH_MS, problemOf, readGames } from "@/library/sites.js";
import { emptyLibrary, getLibrary, updateLibrary } from "@/library/store.js";
import { gameKeyOf, keyOf, readAnalysis, readHanded, readList, updateHanded, updateList } from "@/storage/saved.js";
import { countUse, reportPlayer, reportProblem } from "@/usage/usage.js";

const PAGE = 30;
const MOST_SAVED = 300;

const checkedAt = new Map();

const nameOf = ([site, username]) => `${site}/${username.toLowerCase()}`;
const playerOf = ({ site, players }) => [site, players.you.name ?? ""];
export const isOwnGame = (game, { players }) => players.some((player) => nameOf(player) === nameOf(playerOf(game)));
const isOpen = (players) => getLibrary().players === players;

async function readStories(games) {
  const unknown = games.filter((game) => !getLibrary().stories.has(keyOf(game)));
  const saved = await Promise.all(unknown.map(async (game) => [keyOf(game), await readAnalysis(game)]));
  return saved.filter(([, story]) => story);
}

const withStories = (stories) => new Map([...getLibrary().stories, ...stories]);
const withList = (site, changes) => {
  const { lists } = getLibrary();
  return { ...lists, [site]: { ...lists[site], ...changes } };
};

const isMissing = ([site]) => !getLibrary().lists[site]?.games;

const addHanded = (known, added) => [
  ...added,
  ...known.filter((game) => mayBeLate(game) && !added.some((other) => gameKeyOf(other) === gameKeyOf(game))),
];

async function showSaved(players) {
  const saved = await Promise.all(
    players.map(async (player) => ({
      player,
      list: isMissing(player) ? await readList(...player) : null,
      handed: (await readHanded(...player)) ?? [],
    })),
  );
  const stories = await readStories(saved.flatMap(({ list, handed }) => [...(list?.games ?? []), ...handed]));
  if (!isOpen(players)) return;
  const { lists } = getLibrary();
  const found = saved.flatMap(({ player, list, handed: savedHanded }) => {
    const [site] = player;
    const handed = addHanded(savedHanded, lists[site]?.handed ?? []);
    const news = { ...(isMissing(player) && list), ...(handed.length > 0 && { handed }) };
    return Object.keys(news).length > 0 ? [[site, { ...lists[site], ...news }]] : [];
  });
  updateLibrary({
    lists: { ...lists, ...Object.fromEntries(found) },
    stories: withStories(stories),
    areStoriesReady: true,
  });
}

export function handOver(game) {
  const { site, playedAt } = game;
  if (site !== "chesscom" || !isOwnGame(game, getLibrary()) || !playedAt || !mayBeLate(game)) return;
  updateLibrary({ lists: withList(site, { handed: addHanded(getLibrary().lists[site]?.handed ?? [], [game]) }) });
  updateHanded(...playerOf(game), (saved = []) => addHanded(saved, [game]));
}

async function addGames([site, username], found, join) {
  const { players } = getLibrary();
  const stories = await readStories(found.games);
  if (!isOpen(players)) return;
  const { games, next, since } = join(getLibrary().lists[site], found);
  updateLibrary({ lists: withList(site, { games, next, since, problem: null }), stories: withStories(stories) });
  readInBackground();
  await updateList(site, username, (saved) => shorten(withOlderSaved({ games, next, since }, saved)));
}

const shorten = (list) =>
  list.games.length > MOST_SAVED
    ? { ...list, games: list.games.slice(0, MOST_SAVED), next: list.games[MOST_SAVED - 1].playedAt }
    : list;

const addOlderThan =
  (before) =>
  (known, { games, next }) => {
    if (known.next !== before) return known;
    const listed = new Set(known.games.map(gameKeyOf));
    return { ...known, games: [...known.games, ...games.filter((game) => !listed.has(gameKeyOf(game)))], next };
  };

async function check(player) {
  const [site, username] = player;
  const { players } = getLibrary();
  const { games = [], since } = getLibrary().lists[site] ?? {};
  try {
    const newestKnown = games[0]?.playedAt;
    const latest = await readGames({ site, username, most: PAGE, since: newestKnown && since, newestKnown });
    if (!isOpen(players)) return;
    await addGames(player, latest, joinLists);
    if (latest.games.length > 0) reportPlayer(latest.games[0]);
  } catch (err) {
    console.log(`Couldn't read the games from ${site}`, err);
    const problem = problemOf(err);
    reportProblem(problem, { site, err });
    if (isOpen(players)) updateLibrary({ lists: withList(site, { problem }) });
  } finally {
    if (isOpen(players)) checkedAt.set(nameOf(player), Date.now());
  }
}

const isFresh = (player) => Date.now() - (checkedAt.get(nameOf(player)) ?? 0) < FRESH_MS;

const playersOf = (usernames) => Object.entries(usernames).filter(([, username]) => username);

function changePlayers(players) {
  if (players.map(nameOf).join() === getLibrary().players.map(nameOf).join()) return;
  stopReading();
  checkedAt.clear();
  emptyLibrary(players);
}

export async function openLibrary(usernames) {
  changePlayers(playersOf(usernames));
  const { players, isChecking } = getLibrary();
  if (isChecking || players.length === 0) return;
  const setAsking = (sites) => isOpen(players) && updateLibrary({ asking: new Set(sites) });
  updateLibrary({ isChecking: true });
  await showSaved(players);
  if (!isOpen(players)) return;
  readInBackground();
  if (players.every(isMissing) && isConnectionFast()) prepareStockfish();
  const asked = players.filter((player) => !isFresh(player));
  setAsking(asked.map(([site]) => site));
  await Promise.all(
    asked.map(async (player) => {
      await check(player);
      setAsking([...getLibrary().asking].filter((site) => site !== player[0]));
    }),
  );
  if (isOpen(players)) updateLibrary({ isChecking: false });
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
      const before = lists[site].next;
      const older = await readGames({ site, username, most: PAGE, before });
      if (!isOpen(players)) return;
      await addGames(player, older, addOlderThan(before));
    }
  } catch (err) {
    console.log("Couldn't read older games", err);
    if (asked) reportProblem(problemOf(err), { site: asked, err });
    if (isOpen(players)) updateLibrary({ olderProblem: problemOf(err, null) });
  } finally {
    if (isOpen(players)) updateLibrary({ isLoadingOlder: false });
  }
}
