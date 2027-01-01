import { Chess } from "chess.js";
import { isKept } from "./best-move.js";
import { passTurn, toMove } from "./board.js";
import { winningChance } from "./chances.js";
import { isMine } from "./game.js";

const OPENING_PLIES = 8;
const ALREADY_LOST = 15;
const GIFT = 15;
const REAL_THREAT = 20;
const HARD_TO_SEE = 0.3;

const takesAPiece = ({ captured }) => Boolean(captured) && captured !== "p";

function nameThreat(fen, { pv }) {
  if (!pv?.length) return null;
  const move = new Chess(passTurn(fen)).move({ ...toMove(pv[0]), promotion: "q" });
  return takesAPiece(move) || move.san.endsWith("#") ? move.san : null;
}

export async function findSpotted(game, { chances, findThreat, nodesToThreaten, findShareSlipping }) {
  const { moves, positions } = game;

  async function findThreatMet(ply) {
    if (moves[ply].san.includes("x")) return null;
    let name = null;
    for (const nodes of nodesToThreaten) {
      const threat = await findThreat(positions[ply], nodes);
      if (!threat || chances[ply] - (100 - winningChance(threat)) < REAL_THREAT) return null;
      name = nameThreat(positions[ply], threat);
      if (!name) return null;
    }
    return name;
  }

  async function look(ply) {
    const isChance = chances[ply] - chances[ply - 1] >= GIFT;
    const threat = isChance ? null : await findThreatMet(ply);
    if (!isChance && !threat) return null;
    const held = Math.max(chances[ply], chances[ply + 1]);
    const slipping = await findShareSlipping(ply, { before: held, after: held - REAL_THREAT });
    return slipping >= HARD_TO_SEE ? { ply, ...(threat && { threat }) } : null;
  }

  const yours = Array.from(moves.keys()).filter(
    (ply) => ply >= OPENING_PLIES && isMine(game, ply) && chances[ply] >= ALREADY_LOST && isKept(chances, ply),
  );
  return (await Promise.all(yours.map(look))).filter(Boolean);
}
