import { turnOf } from "@/game/moments.js";
import { patternOf } from "@/library/patterns.js";
import { dayOf, practisedKeyOf, RESULTS } from "@/library/practice.js";

const ALIKE = {
  threat: ["threat", "danger"],
  chance: ["chance"],
};
const ONLY_IF_THE_SAME_KIND = ["tactic", "chance"];
const COMPARED = ["danger", "threat", "tactic", "mate", "king", "chance"];

const wasFoundBefore = (entry, { playedAt }) =>
  entry !== undefined &&
  entry.result !== RESULTS.shown &&
  (entry.at ? entry.at < playedAt : entry.day < dayOf(new Date(playedAt)));

function findReplayed(game, { games, storyOf, practised }) {
  return games.flatMap((earlier) => {
    const story = earlier.result !== "won" && earlier.playedAt < game.playedAt ? storyOf(earlier) : null;
    const turn = story && turnOf(story);
    if (!turn?.mine || !wasFoundBefore(practised[practisedKeyOf(earlier, turn.ply)], game)) return [];
    return [{ game: earlier, pattern: patternOf(story), kind: turn.reason.kind }];
  });
}

function findSameMistake(game, analysis, replayed) {
  const turn = turnOf(analysis);
  const pattern = patternOf(analysis);
  if (game.result === "won" || !turn?.mine || !COMPARED.includes(pattern)) return null;
  const isSame = (earlier) =>
    earlier.pattern === pattern && (!ONLY_IF_THE_SAME_KIND.includes(pattern) || earlier.kind === turn.reason.kind);
  const earlier = replayed.find(isSame);
  return earlier ? { name: "again", earlier } : null;
}

function findSeen({ spotted }, replayed) {
  const found = spotted.flatMap((seen) => {
    const alike = ALIKE[seen.threat ? "threat" : "chance"];
    const earlier = replayed.find(({ pattern }) => alike.includes(pattern));
    return earlier ? [{ name: "seen", earlier, ...seen }] : [];
  });
  return found.at(-1) ?? null;
}

export function findSinceReplayed(game, analysis, library) {
  if (!game.playedAt) return null;
  const replayed = findReplayed(game, library).toSorted((a, b) => b.game.playedAt - a.game.playedAt);
  return findSameMistake(game, analysis, replayed) ?? findSeen(analysis, replayed);
}
