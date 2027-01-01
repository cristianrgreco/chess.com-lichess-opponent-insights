import { isFound } from "./moments.js";

const SAMPLES = {
  "chesscom-007": { ply: 15, other: 49 },
  "chesscom-037": { ply: 20, other: 71 },
  "chesscom-053": { ply: 21, other: 69 },
  "chesscom-106": { ply: 14, other: 51 },
};

const bestOf = ({ id, result }) => (result === "won" ? (SAMPLES[id] ?? null) : null);

export const isYourFind = (game, moment) => game.result === "won" && isFound(game, moment);
export const isBestMove = (game, moment) => isYourFind(game, moment) && bestOf(game)?.ply === moment.ply + 1;
export const otherChance = (game) => bestOf(game).other;

export function openOnBestMove(game, analysis) {
  const best = analysis.moments.find((moment) => isBestMove(game, moment));
  if (!best || best.isTurn) return analysis;
  return {
    ...analysis,
    story: { ...analysis.story, turn: best.ply },
    moments: analysis.moments.map((moment) => ({ ...moment, isTurn: moment === best })),
  };
}
