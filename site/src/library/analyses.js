import { analyseGame } from "@insights/analysis.js";
import { isListed } from "@/library/lists.js";
import { getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, saveAnalysis, saveAnswers } from "@/storage/saved.js";

const STORY_PHASES = ["explaining", "complete", "interrupted"];
export const hasStory = ({ phase }) => STORY_PHASES.includes(phase);

export const saysLess = (next, known) =>
  next.phase === "explaining" &&
  (known.phase === "complete" || known.moments.some(({ ply }) => !next.moments.some((moment) => moment.ply === ply)));

export const analysisOf = (game) => getLibrary().stories.get(keyOf(game));

function show(game, analysis) {
  const key = keyOf(game);
  const { lists, stories, batch } = getLibrary();
  const isNews = !stories.has(key) && isListed(lists, game);
  updateLibrary({
    stories: new Map(stories).set(key, analysis),
    ...(isNews && { batch: { ...batch, read: new Set(batch.read).add(key) } }),
  });
}

export async function recall(game) {
  const known = analysisOf(game);
  if (known?.phase === "complete") return known;
  const saved = await readAnalysis(game);
  if (saved) show(game, saved);
  return saved ?? known;
}

function keep(game, analysis) {
  show(game, analysis);
  saveAnalysis(game, analysis);
}

const untilLeft = (signal, guessMoves) => (positions) =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    guessMoves(positions).then(resolve, reject);
  });

export async function analyse(game, engine, { signal, onUpdate, onlyTheStory = false, people = null, ...options }) {
  let latest = null;
  function save() {
    saveAnswers(game, engine.answers);
    if (latest) keep(game, latest);
  }
  signal.addEventListener("abort", save, { once: true });
  const analysis = await analyseGame(game, engine, {
    ...options,
    guessMoves: people && untilLeft(signal, people.guessMoves),
    onlyTheStory,
    onUpdate(progress) {
      if (signal.aborted) return;
      onUpdate(progress);
      if (progress.step) people?.prepare();
      const known = analysisOf(game);
      if (progress.phase !== "explaining" || (known && saysLess(progress, known))) return;
      latest = progress;
      if (!known) save();
    },
  });
  signal.throwIfAborted();
  signal.removeEventListener("abort", save);
  if (onlyTheStory) return latest;
  latest = analysis;
  save();
  return analysis;
}
