import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine, readingCapacity } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { isReadable, shownGames } from "@/library/lists.js";
import { getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, readStory, saveAnswers, saveStory } from "@/storage/saved.js";

let reading = null;
let holds = 0;

const mayRead = () => holds === 0 && !getLibrary().hasFailed && document.visibilityState === "visible";

const lostFirst = (a, b) => (b.result === "lost") - (a.result === "lost") || b.playedAt - a.playedAt;

function nextToRead() {
  const { lists, stories, beingRead } = getLibrary();
  return shownGames(lists)
    .filter((game) => isReadable(game) && !stories.has(keyOf(game)) && !beingRead.has(keyOf(game)))
    .toSorted(lostFirst)[0];
}

export async function readInBackground() {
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
      updateLibrary({ hasFailed: true });
    }
  } finally {
    if (reading === controller) reading = null;
  }
}

export function stopReading() {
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

async function readUnread(signal) {
  const { workers, games } = readingCapacity();
  const engine = createBrowserEngine({ size: workers });
  const stopped = untilStopped(signal);
  stopped.catch(() => engine.stop());
  const readLoop = async () => {
    for (let game = nextToRead(); game; game = nextToRead()) await readOne(game, engine, stopped);
  };
  try {
    await Promise.all(Array.from({ length: games }, readLoop));
  } finally {
    engine.stop();
  }
}

const untilStopped = (signal) =>
  new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));

async function readOne(game, engine, stopped) {
  const key = keyOf(game);
  updateLibrary({ beingRead: new Set(getLibrary().beingRead).add(key) });
  try {
    const story = await Promise.race([findStory(game, engine), stopped]);
    await saveStory(game, story);
    updateLibrary({ stories: new Map(getLibrary().stories).set(key, story) });
  } finally {
    const rest = new Set(getLibrary().beingRead);
    rest.delete(key);
    updateLibrary({ beingRead: rest });
  }
}

async function findStory(game, engine) {
  const saved = (await readStory(game)) ?? (await readAnalysis(game));
  if (saved) return saved;
  const remembering = createRememberingEngine(engine);
  const story = await analyseGame(game, remembering, { onlyTheStory: true });
  await saveAnswers(game, remembering.answers);
  return story;
}
