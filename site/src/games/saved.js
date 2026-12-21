const DATABASE = "games";
const STORE = "analyses";
const VERSION = 1;

const toPromise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function openDatabase() {
  const request = indexedDB.open(DATABASE, VERSION);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  return toPromise(request);
}

async function withStore(mode, run) {
  try {
    const database = await openDatabase();
    const result = await toPromise(run(database.transaction(STORE, mode).objectStore(STORE)));
    database.close();
    return result;
  } catch (err) {
    console.log("Couldn't use the browser's storage", err);
    return undefined;
  }
}

export const ANALYSIS_VERSION = 3;
const ANSWERS_VERSION = 2;
const LIST_VERSION = 2;
const nameOf = ({ site, id, side, moves }) => [site, id, side, moves.length].join("/");
export const keyOf = (game) => `${ANALYSIS_VERSION}/${nameOf(game)}`;

export const saveAnalysis = (game, analysis) => withStore("readwrite", (store) => store.put(analysis, keyOf(game)));
export const readAnalysis = (game) => withStore("readonly", (store) => store.get(keyOf(game)));

const storyKeyOf = (game) => `story/${keyOf(game)}`;
export const saveStory = (game, story) => withStore("readwrite", (store) => store.put(story, storyKeyOf(game)));
export const readStory = (game) => withStore("readonly", (store) => store.get(storyKeyOf(game)));

const answersKeyOf = (game) => `answers/${ANSWERS_VERSION}/${nameOf(game)}`;
export const saveAnswers = (game, answers) => withStore("readwrite", (store) => store.put(answers, answersKeyOf(game)));
export const readAnswers = (game) => withStore("readonly", (store) => store.get(answersKeyOf(game)));

const listKeyOf = (site, username) => `games/${LIST_VERSION}/${site}/${username.toLowerCase()}`;
export const saveList = (site, username, list) =>
  withStore("readwrite", (store) => store.put(list, listKeyOf(site, username)));
export const readList = (site, username) => withStore("readonly", (store) => store.get(listKeyOf(site, username)));

const PAUSED = "reading-paused";
export const readIsPaused = () => localStorage.getItem(PAUSED) === "true";
export const saveIsPaused = (isPaused) => localStorage.setItem(PAUSED, String(isPaused));

const PLAYERS = "players";
export function readPlayers() {
  try {
    return JSON.parse(localStorage.getItem(PLAYERS)) ?? {};
  } catch {
    return {};
  }
}
export const savePlayers = (players) => localStorage.setItem(PLAYERS, JSON.stringify(players));

const PRACTISED = "practised";
export function readPractised() {
  try {
    return JSON.parse(localStorage.getItem(PRACTISED)) ?? {};
  } catch {
    return {};
  }
}
export const savePractised = (practised) => localStorage.setItem(PRACTISED, JSON.stringify(practised));

const VIEWED = "viewed";
const MOST_VIEWED = 2000;
const viewedKeyOf = ({ site, id, side }) => [site, id, side].join("/");
function readViewed() {
  try {
    return JSON.parse(localStorage.getItem(VIEWED)) ?? [];
  } catch {
    return [];
  }
}
export function findViewed(games) {
  const viewed = new Set(readViewed());
  return new Set(games.filter((game) => viewed.has(viewedKeyOf(game))));
}
export function saveViewed(game) {
  const others = readViewed().filter((key) => key !== viewedKeyOf(game));
  localStorage.setItem(VIEWED, JSON.stringify([viewedKeyOf(game), ...others].slice(0, MOST_VIEWED)));
}

const HAS_EXTENSION = "has-extension";
export const readHasExtension = () => localStorage.getItem(HAS_EXTENSION) === "true";
export const saveHasExtension = () => localStorage.setItem(HAS_EXTENSION, "true");

const BOARDS = "boards";
export function readBoards() {
  try {
    return JSON.parse(localStorage.getItem(BOARDS)) ?? {};
  } catch {
    return {};
  }
}
export const saveBoards = (boards) => localStorage.setItem(BOARDS, JSON.stringify(boards));

export async function forgetEverything() {
  localStorage.clear();
  sessionStorage.clear();
  await toPromise(indexedDB.deleteDatabase(DATABASE)).catch((err) => console.log("Couldn't clear the storage", err));
}

const VERDICTS = "verdicts";
export function readVerdicts() {
  try {
    return JSON.parse(localStorage.getItem(VERDICTS)) ?? {};
  } catch {
    return {};
  }
}
export const saveVerdicts = (verdicts) => localStorage.setItem(VERDICTS, JSON.stringify(verdicts));

const LANGUAGE = "language";
export const readLanguage = () => localStorage.getItem(LANGUAGE);
export const saveLanguage = (code) => localStorage.setItem(LANGUAGE, code);
