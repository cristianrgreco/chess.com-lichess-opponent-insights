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

const ANALYSIS_VERSION = 4;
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

const put = (key, value) => withStore("readwrite", (store) => store.put(value, key));
const get = (key) => withStore("readonly", (store) => store.get(key));

export const saveAnalysis = (game, analysis) => put(keyOf(game), analysis);
export const readAnalysis = (game) => get(keyOf(game));

const storyKeyOf = (game) => `story/${keyOf(game)}`;
export const saveStory = (game, story) => put(storyKeyOf(game), story);
export const readStory = (game) => get(storyKeyOf(game));

const answersKeyOf = (game) => `answers/${ANSWERS_VERSION}/${nameOf(game)}`;
export const saveAnswers = (game, answers) => put(answersKeyOf(game), answers);
export const readAnswers = (game) => get(answersKeyOf(game));

const listKeyOf = (site, username) => `games/${LIST_VERSION}/${site}/${username.toLowerCase()}`;
export const saveList = (site, username, list) => put(listKeyOf(site, username), list);
export const readList = (site, username) => get(listKeyOf(site, username));

const PAUSED = "reading-paused";
export const readIsPaused = () => lasting.get(PAUSED) === "true";
export const saveIsPaused = (isPaused) => lasting.set(PAUSED, String(isPaused));

const PLAYERS = "players";
export const readPlayers = () => lasting.readJson(PLAYERS, {});
export const savePlayers = (players) => lasting.saveJson(PLAYERS, players);

const PRACTISED = "practised";
export const readPractised = () => lasting.readJson(PRACTISED, {});
export const savePractised = (practised) => lasting.saveJson(PRACTISED, practised);

const VIEWED = "viewed";
const FINISHED = "finished";
const MOST_MARKED = 2000;
const markKeyOf = ({ site, id, side }) => [site, id, side].join("/");
const readMarks = (name) => lasting.readJson(name, []);
function keepLatest(name, entry, isSame) {
  lasting.saveJson(name, [entry, ...readMarks(name).filter((other) => !isSame(other))].slice(0, MOST_MARKED));
}
export const saveViewed = (game) => keepLatest(VIEWED, markKeyOf(game), (key) => key === markKeyOf(game));
export const saveFinished = (game) => keepLatest(FINISHED, markKeyOf(game), (key) => key === markKeyOf(game));

const LEARNED = "learned";
export const readLearned = (game) => new Map(readMarks(LEARNED)).get(markKeyOf(game)) ?? [];
export const saveLearned = (game, insights) =>
  keepLatest(LEARNED, [markKeyOf(game), insights], ([key]) => key === markKeyOf(game));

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
export const readBoards = () => lasting.readJson(BOARDS, {});
export const saveBoards = (boards) => lasting.saveJson(BOARDS, boards);

export async function forgetEverything() {
  lasting.clear();
  passing.clear();
  await toPromise(indexedDB.deleteDatabase(DATABASE)).catch((err) => console.log("Couldn't clear the storage", err));
}

const VERDICTS = "verdicts";
export const readVerdicts = () => lasting.readJson(VERDICTS, {});
export const saveVerdicts = (verdicts) => lasting.saveJson(VERDICTS, verdicts);

const LANGUAGE = "language";
export const readLanguage = () => lasting.get(LANGUAGE);
export const saveLanguage = (code) => lasting.set(LANGUAGE, code);
