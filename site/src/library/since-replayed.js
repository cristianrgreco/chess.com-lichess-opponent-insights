import { turnOf } from "@/game/moments.js";
import { patternOf } from "@/library/patterns.js";
import { isOwnGame } from "@/library/library.js";
import { dayOf, practisedKeyOf, RESULTS } from "@/library/practice.js";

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
    return [{ game: earlier, pattern: patternOf(earlier, story), kind: turn.reason.kind }];
  });
}

export function findSinceReplayed(game, analysis, library) {
  if (!game.playedAt || !isOwnGame(game, library)) return null;
  const turn = turnOf(analysis);
  const pattern = patternOf(game, analysis);
  if (game.result === "won" || !turn?.mine || !COMPARED.includes(pattern)) return null;
  const isSame = (earlier) =>
    earlier.pattern === pattern && (!ONLY_IF_THE_SAME_KIND.includes(pattern) || earlier.kind === turn.reason.kind);
  const newestFirst = findReplayed(game, library).toSorted((a, b) => b.game.playedAt - a.game.playedAt);
  return newestFirst.find(isSame) ?? null;
}
