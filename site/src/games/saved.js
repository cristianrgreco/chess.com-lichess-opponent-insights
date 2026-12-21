import { lasting, passing } from "@/games/storage.js";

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

export const ANALYSIS_VERSION = 4;
const ANSWERS_VERSION = 3;
const LIST_VERSION = 2;
const HASH_SIZE = 2 ** 32;
const hashOf = (words) =>
  words.reduce(
    (hash, word) =>
      Array.from(String(word)).reduce((sum, letter) => (sum * 31 + letter.charCodeAt()) % HASH_SIZE, hash),
    7,
  );
const nameOf = ({ site, id, side, result, ending, moves }) =>
  [site, id, side, hashOf([result, ending, ...moves.map(({ uci }) => uci)]).toString(36)].join("/");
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
export const readIsPaused = () => lasting.get(PAUSED) === "true";
export const saveIsPaused = (isPaused) => lasting.set(PAUSED, String(isPaused));

const PLAYERS = "players";
export function readPlayers() {
  try {
    return JSON.parse(lasting.get(PLAYERS)) ?? {};
  } catch {
    return {};
  }
}
export const savePlayers = (players) => lasting.set(PLAYERS, JSON.stringify(players));

const PRACTISED = "practised";
export function readPractised() {
  try {
    return JSON.parse(lasting.get(PRACTISED)) ?? {};
  } catch {
    return {};
  }
}
export const savePractised = (practised) => lasting.set(PRACTISED, JSON.stringify(practised));

const VIEWED = "viewed";
const FINISHED = "finished";
const MOST_MARKED = 2000;
const markKeyOf = ({ site, id, side }) => [site, id, side].join("/");
function readMarks(name) {
  try {
    return JSON.parse(lasting.get(name)) ?? [];
  } catch {
    return [];
  }
}
function saveMark(name, game) {
  const others = readMarks(name).filter((key) => key !== markKeyOf(game));
  lasting.set(name, JSON.stringify([markKeyOf(game), ...others].slice(0, MOST_MARKED)));
}
export const saveViewed = (game) => saveMark(VIEWED, game);
export const saveFinished = (game) => saveMark(FINISHED, game);

const LEARNED = "learned";
function readAllLearned() {
  try {
    return JSON.parse(lasting.get(LEARNED)) ?? [];
  } catch {
    return [];
  }
}
export const readLearned = (game) => new Map(readAllLearned()).get(markKeyOf(game)) ?? [];
export function saveLearned(game, insights) {
  const others = readAllLearned().filter(([key]) => key !== markKeyOf(game));
  lasting.set(LEARNED, JSON.stringify([[markKeyOf(game), insights], ...others].slice(0, MOST_MARKED)));
}

export function findMarks(games) {
  const [viewed, finished] = [VIEWED, FINISHED].map((name) => new Set(readMarks(name)));
  return new Map(
    games.flatMap((game) => {
      const key = markKeyOf(game);
      if (finished.has(key)) return [[game, FINISHED]];
      return viewed.has(key) ? [[game, VIEWED]] : [];
    }),
  );
}

const HAS_EXTENSION = "has-extension";
export const readHasExtension = () => lasting.get(HAS_EXTENSION) === "true";
export const saveHasExtension = () => lasting.set(HAS_EXTENSION, "true");

const BOARDS = "boards";
export function readBoards() {
  try {
    return JSON.parse(lasting.get(BOARDS)) ?? {};
  } catch {
    return {};
  }
}
export const saveBoards = (boards) => lasting.set(BOARDS, JSON.stringify(boards));

export async function forgetEverything() {
  lasting.clear();
  passing.clear();
  await toPromise(indexedDB.deleteDatabase(DATABASE)).catch((err) => console.log("Couldn't clear the storage", err));
}

const VERDICTS = "verdicts";
export function readVerdicts() {
  try {
    return JSON.parse(lasting.get(VERDICTS)) ?? {};
  } catch {
    return {};
  }
}
export const saveVerdicts = (verdicts) => lasting.set(VERDICTS, JSON.stringify(verdicts));

const LANGUAGE = "language";
export const readLanguage = () => lasting.get(LANGUAGE);
export const saveLanguage = (code) => lasting.set(LANGUAGE, code);
