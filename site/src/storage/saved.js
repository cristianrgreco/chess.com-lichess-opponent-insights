import { lasting, passing } from "@/storage/browser-storage.js";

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
  let database;
  try {
    database = await openDatabase();
    return await run(database.transaction(STORE, mode).objectStore(STORE));
  } catch (err) {
    console.log("Couldn't use the browser's storage", err);
    return undefined;
  } finally {
    database?.close();
  }
}

const ANALYSIS_VERSION = 8;
const ANSWERS_VERSION = 3;
const LIST_VERSION = 2;
const HASH_SIZE = 2 ** 32;
const hashOf = (words) =>
  words.reduce(
    (hash, word) =>
      Array.from(String(word)).reduce((sum, letter) => (sum * 31 + letter.charCodeAt()) % HASH_SIZE, hash),
    7,
  );
export const gameKeyOf = ({ site, id, side }) => [site, id, side].join("/");
const nameOf = ({ result, ending, moves, ...game }) =>
  [gameKeyOf(game), hashOf([result, ending, ...moves.map(({ uci }) => uci)]).toString(36)].join("/");
export const keyOf = (game) => `${ANALYSIS_VERSION}/${nameOf(game)}`;

const put = (key, value) => withStore("readwrite", (store) => toPromise(store.put(value, key)));
const get = (key) => withStore("readonly", (store) => toPromise(store.get(key)));
const update = (key, change) =>
  withStore("readwrite", async (store) => {
    const saved = await toPromise(store.get(key));
    return toPromise(store.put(change(saved), key));
  });

const storyKeyOf = (game) => `story/${keyOf(game)}`;
export const saveAnalysis = (game, analysis) =>
  put(analysis.phase === "complete" ? keyOf(game) : storyKeyOf(game), analysis);
export const readAnalysis = (game) =>
  withStore("readonly", async (store) => {
    const whole = await toPromise(store.get(keyOf(game)));
    if (whole) return whole;
    const story = await toPromise(store.get(storyKeyOf(game)));
    return story && { ...story, phase: "explaining" };
  });

const answersKeyOf = (game) => `answers/${ANSWERS_VERSION}/${nameOf(game)}`;
export const readAnswers = (game) => get(answersKeyOf(game));
export async function saveAnswers(game, answers) {
  if (Object.keys(answers).length === 0) return;
  await update(answersKeyOf(game), (saved) => ({ ...saved, ...answers }));
}

const listKeyOf = (site, username) => `games/${LIST_VERSION}/${site}/${username.toLowerCase()}`;
export const updateList = (site, username, change) => update(listKeyOf(site, username), change);
export const readList = (site, username) => get(listKeyOf(site, username));

const handedKeyOf = (site, username) => `handed/${LIST_VERSION}/${site}/${username.toLowerCase()}`;
export const updateHanded = (site, username, change) => update(handedKeyOf(site, username), change);
export const readHanded = (site, username) => get(handedKeyOf(site, username));

const PLAYERS = "players";
export const readPlayers = () => lasting.readJson(PLAYERS, {});
export const hasPlayers = () => Object.values(readPlayers()).some(Boolean);
export const savePlayers = (players) => lasting.saveJson(PLAYERS, players);

const PRACTISED = "practised";
export const readPractised = () => lasting.readJson(PRACTISED, {});
export const savePractised = (practised) => lasting.saveJson(PRACTISED, practised);

const VIEWED = "viewed";
const FINISHED = "finished";
const MOST_MARKED = 2000;
const readMarks = (name) => lasting.readJson(name, []);
function keepLatest(name, entry, isSame) {
  lasting.saveJson(name, [entry, ...readMarks(name).filter((other) => !isSame(other))].slice(0, MOST_MARKED));
}
export const saveViewed = (game) => keepLatest(VIEWED, gameKeyOf(game), (key) => key === gameKeyOf(game));
export const saveFinished = (game) => keepLatest(FINISHED, gameKeyOf(game), (key) => key === gameKeyOf(game));

const LEARNED = "learned";
export const readLearned = (game) => new Map(readMarks(LEARNED)).get(gameKeyOf(game)) ?? [];
export const saveLearned = (game, insights) =>
  keepLatest(LEARNED, [gameKeyOf(game), insights], ([key]) => key === gameKeyOf(game));

export function findMarks(games) {
  const [viewed, finished] = [VIEWED, FINISHED].map((name) => new Set(readMarks(name)));
  return new Map(
    games.flatMap((game) => {
      const key = gameKeyOf(game);
      if (finished.has(key)) return [[game, FINISHED]];
      return viewed.has(key) ? [[game, VIEWED]] : [];
    }),
  );
}

const PLAYED_OUT = "played-out";
export const readPlayedOut = () => new Set(readMarks(PLAYED_OUT));
export const savePlayedOut = (key) => keepLatest(PLAYED_OUT, key, (other) => other === key);

const CHECKED = "checked";
export const readChecked = () => new Map(readMarks(CHECKED));
export const saveChecked = (key, isReachable) => keepLatest(CHECKED, [key, isReachable], ([other]) => other === key);

const HAS_EXTENSION = "has-extension";
export const readHasExtension = () => lasting.get(HAS_EXTENSION) === "true";
export const saveHasExtension = () => lasting.set(HAS_EXTENSION, "true");

const BOARDS = "boards";
export const readBoards = () => lasting.readJson(BOARDS, {});
export const saveBoards = (boards) => lasting.saveJson(BOARDS, boards);

export async function forgetEverything() {
  lasting.clear();
  passing.clear();
  try {
    await toPromise(indexedDB.deleteDatabase(DATABASE));
  } catch (err) {
    console.log("Couldn't clear the storage", err);
  }
}

const VERDICTS = "verdicts";
export const readVerdicts = () => lasting.readJson(VERDICTS, {});
export const saveVerdicts = (verdicts) => lasting.saveJson(VERDICTS, verdicts);

const LANGUAGE = "language";
export const readLanguage = () => lasting.get(LANGUAGE);
export const saveLanguage = (code) => lasting.set(LANGUAGE, code);
