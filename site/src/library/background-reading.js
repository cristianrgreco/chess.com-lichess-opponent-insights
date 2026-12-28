import { shareRead } from "@insights/progress.js";
import { createBrowserEngine, readingCapacity } from "@/engine/browser-engine.js";
import { download, engineProblemOf } from "@/engine/download.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { analyse, recall } from "@/library/analyses.js";
import { isReadable, shownGames } from "@/library/lists.js";
import { getLibrary, sharesRead, updateLibrary } from "@/library/store.js";
import { keyOf, readAnswers } from "@/storage/saved.js";
import { reportError } from "@/usage/usage.js";

const DONE_SHOWS_MS = 1000;

let reading = null;
let holds = 0;
let closing = null;

const mayRead = () => holds === 0 && !getLibrary().engineProblem && document.visibilityState === "visible";

const lostFirst = (a, b) => (b.result === "lost") - (a.result === "lost") || b.playedAt - a.playedAt;

function nextToRead() {
  const { lists, stories, beingRead } = getLibrary();
  return shownGames(lists)
    .filter((game) => isReadable(game) && !stories.has(keyOf(game)) && !beingRead.has(keyOf(game)))
    .toSorted(lostFirst)[0];
}

async function inOneTabAtOnce(signal, read) {
  let isAllowed = false;
  try {
    await navigator.locks.request("reading", { signal }, () => {
      isAllowed = true;
      return read();
    });
  } catch (err) {
    if (isAllowed || signal.aborted) throw err;
    await read();
  }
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
    await inOneTabAtOnce(signal, () => readUnread(signal, current));
  } catch (err) {
    if (!signal.aborted) {
      console.error("Couldn't read the games", err);
      reportError(err);
      updateLibrary({ engineProblem: engineProblemOf(err) });
      controller.abort();
    }
  } finally {
    forget(current);
  }
  closing = setTimeout(() => !reading && !nextToRead() && startBatch(), DONE_SHOWS_MS);
}

export function readAgain() {
  updateLibrary({ engineProblem: null });
  readInBackground();
}

download.subscribe(() => download.get().isReady && getLibrary().engineProblem === "download" && readAgain());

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
    if (nextToRead()) readInBackground();
    else startBatch();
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
  updateLibrary({ beingRead: new Set(getLibrary().beingRead).add(key) });
  try {
    await Promise.race([findStory(game, { engine, signal, showShare }), stopped]);
  } finally {
    updateLibrary({ beingRead: new Set([...getLibrary().beingRead].filter((other) => other !== key)) });
    sharesRead.set(new Map([...sharesRead.get()].filter(([other]) => other !== key)));
  }
}

async function findStory(game, { engine, signal, showShare }) {
  if (await recall(game)) return;
  const remembering = createRememberingEngine(engine, await readAnswers(game));
  signal.throwIfAborted();
  await analyse(game, remembering, {
    signal,
    onlyTheStory: true,
    onUpdate: (progress) => showShare(progress.phase === "reading" ? shareRead(progress) : 1),
  });
}
