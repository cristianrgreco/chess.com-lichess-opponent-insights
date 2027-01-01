import { analyseGame } from "@insights/analysis.js";
import { isListed } from "@/library/lists.js";
import { getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, saveAnalysis, saveAnswers } from "@/storage/saved.js";

const STORY_PHASES = ["explaining", "complete", "interrupted"];
export const hasStory = ({ phase }) => STORY_PHASES.includes(phase);

const tellsAsMuch = (moment, { ply, avoiding }) =>
  moment.ply === ply && (avoiding === undefined || moment.avoiding !== undefined);
export const saysLess = (next, known) =>
  next.phase === "explaining" &&
  (known.phase === "complete" ||
    known.moments.some((said) => !next.moments.some((moment) => tellsAsMuch(moment, said))));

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

export async function analyse(game, engine, { signal, onUpdate, onlyTheStory = false, ...options }) {
  let latest = null;
  function save() {
    saveAnswers(game, engine.answers);
    if (latest) keep(game, latest);
  }
  signal.addEventListener("abort", save, { once: true });
  const analysis = await analyseGame(game, engine, {
    ...options,
    onlyTheStory,
    onUpdate(progress) {
      onUpdate(progress);
      const known = analysisOf(game);
      if (progress.phase !== "explaining" || (known && saysLess(progress, known))) return;
      latest = progress;
      if (!known) save();
    },
  });
  signal.removeEventListener("abort", save);
  if (onlyTheStory) return latest;
  latest = analysis;
  save();
  return analysis;
}
