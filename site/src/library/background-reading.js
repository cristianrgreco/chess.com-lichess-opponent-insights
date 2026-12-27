import { analyseGame } from "@insights/analysis.js";
import { shareRead } from "@insights/progress.js";
import { createBrowserEngine, readingCapacity } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { isReadable, shownGames } from "@/library/lists.js";
import { getLibrary, sharesRead, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, readStory, saveAnswers, saveStory } from "@/storage/saved.js";

const DONE_SHOWS_MS = 1000;

let reading = null;
let holds = 0;
let closing = null;

const mayRead = () => holds === 0 && !getLibrary().hasFailed && document.visibilityState === "visible";

const lostFirst = (a, b) => (b.result === "lost") - (a.result === "lost") || b.playedAt - a.playedAt;

function nextToRead() {
  const { lists, stories, beingRead } = getLibrary();
  return shownGames(lists)
    .filter((game) => isReadable(game) && !stories.has(keyOf(game)) && !beingRead.has(keyOf(game)))
    .toSorted(lostFirst)[0];
}

export async function readInBackground() {
  if (!mayRead() || !nextToRead()) return;
  if (reading) {
    reading.readMore();
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const current = { stop: () => controller.abort(), readMore: () => {} };
  reading = current;
  clearTimeout(closing);
  try {
    if (navigator.locks) await navigator.locks.request("reading", { signal }, () => readUnread(signal, current));
    else await readUnread(signal, current);
  } catch (err) {
    if (!signal.aborted) {
      console.error("Couldn't read the games", err);
      updateLibrary({ hasFailed: true });
    }
  } finally {
    forget(current);
  }
  closing = setTimeout(() => !reading && !nextToRead() && startBatch(), DONE_SHOWS_MS);
}

function forget(session) {
  if (reading === session) reading = null;
}

export const startBatch = () => updateLibrary({ batch: { id: getLibrary().batch.id + 1, read: new Set() } });

export function stopReading() {
  reading?.stop();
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

async function readUnread(signal, current) {
  signal.throwIfAborted();
  const { workers, games } = readingCapacity();
  const engine = createBrowserEngine({ size: workers });
  const stopped = untilStopped(signal);
  try {
    await new Promise((resolve, reject) => {
      let reads = 0;
      const end = (settle) => (result) => {
        forget(current);
        settle(result);
      };
      current.readMore = () => {
        if (reading !== current) return;
        for (let game = nextToRead(); game && reads < games; game = nextToRead()) {
          reads++;
          readOne(game, { engine, signal, stopped }).then(() => {
            reads--;
            current.readMore();
          }, end(reject));
        }
        if (reads === 0) end(resolve)();
      };
      stopped.catch(end(reject));
      current.readMore();
    });
  } finally {
    engine.stop();
  }
}

const untilStopped = (signal) =>
  new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));

async function readOne(game, { engine, signal, stopped }) {
  const key = keyOf(game);
  const showShare = (share) => sharesRead.set(new Map(sharesRead.get()).set(key, share));
  let story = null;
  updateLibrary({ beingRead: new Set(getLibrary().beingRead).add(key) });
  try {
    story = await Promise.race([findStory(game, { engine, signal, showShare }), stopped]);
    await saveStory(game, story);
  } finally {
    const { stories, batch, beingRead } = getLibrary();
    updateLibrary({
      ...(story && {
        stories: new Map(stories).set(key, story),
        batch: { ...batch, read: new Set(batch.read).add(key) },
      }),
      beingRead: new Set([...beingRead].filter((other) => other !== key)),
    });
    sharesRead.set(new Map([...sharesRead.get()].filter(([other]) => other !== key)));
  }
}

async function findStory(game, { engine, signal, showShare }) {
  const saved = (await readStory(game)) ?? (await readAnalysis(game));
  if (saved) return saved;
  signal.throwIfAborted();
  const remembering = createRememberingEngine(engine);
  const story = await analyseGame(game, remembering, {
    onlyTheStory: true,
    onUpdate: (progress) => showShare(progress.phase === "reading" ? shareRead(progress) : 1),
  });
  await saveAnswers(game, remembering.answers);
  return story;
}
