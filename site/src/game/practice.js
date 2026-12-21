import { quizOf, turnOf } from "@/game/moments.js";
import { patternOf } from "@/game/patterns.js";

export const SET_SIZE = 5;

const keyOf = ({ site, id, side }, ply) => [site, id, side, ply].join("/");

export function findPuzzles(games, storyOf, pattern = null) {
  return games.flatMap((game) => {
    const analysis = game.result === "won" ? null : storyOf(game);
    const moment = analysis && turnOf(analysis);
    if (!moment?.mine || (pattern && patternOf(analysis) !== pattern)) return [];
    const quiz = quizOf(game, analysis, moment);
    return quiz?.answer ? [{ key: keyOf(game, moment.ply), game, analysis, moment, quiz }] : [];
  });
}

export function chooseSet(puzzles, practised) {
  const isNew = ({ key }) => !(key in practised);
  const wasMissed = ({ key }) => practised[key] === "shown";
  return [...puzzles.filter(isNew), ...puzzles.filter(wasMissed)].slice(0, SET_SIZE);
}
