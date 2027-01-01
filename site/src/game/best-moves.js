import { isFound } from "./moments.js";

const SAMPLES = {
  "chesscom-037": [
    { ply: 20, other: 71 },
    {
      ply: 24,
      other: 60,
      chance: 74,
      takes: "b",
      bestMoves: ["dxe6", "Ne5", "Nxe5", "dxe5", "Qxe5", "Qd3", "Qb5+", "Qxb5", "exf7+", "Kxf7", "axb5"],
    },
  ],
  "chesscom-053": [
    {
      ply: 15,
      other: 45,
      chance: 56,
      bestMoves: ["g6", "Nxg6", "Bxg6"],
    },
    { ply: 21, other: 69 },
  ],
};

export const bestMovesOf = ({ id, result }) => (result === "won" ? (SAMPLES[id] ?? []) : []);

export function withBestMoves(game, analysis) {
  const best = bestMovesOf(game).filter(({ bestMoves }) => bestMoves);
  if (best.length === 0 || analysis.phase !== "complete") return analysis;
  const added = best.map(({ ply, chance, ...facts }) => ({
    ply,
    mine: true,
    isTurn: false,
    isOnCard: false,
    before: chance,
    after: chance,
    reason: { kind: "onlyMove", best: game.moves[ply].san, bestUci: game.moves[ply].uci, replyMoves: [], ...facts },
  }));
  return { ...analysis, moments: [...analysis.moments, ...added].toSorted((a, b) => a.ply - b.ply) };
}

export const otherChance = (game, ply) => bestMovesOf(game).find((best) => best.ply === ply)?.other ?? null;
export const isYourFind = (game, moment) => game.result === "won" && isFound(game, moment);
export const isOnlyMove = ({ reason }) => reason.kind === "onlyMove";
