import { Chess } from "chess.js";
import { explainTry } from "@insights/analysis.js";
import { passTurn, toMove } from "@insights/board.js";
import { isMine } from "@insights/game.js";

const WORTH_A_WORD = 5;
const LOST = 10;
const SLIP = 10;
const REAL_THREAT = 15;

export function verdictOf({ mine, before, after }) {
  const [had, kept] = mine ? [before, after] : [100 - before, 100 - after];
  const cost = Math.round(had) - Math.round(kept);
  if (cost < WORTH_A_WORD || had <= LOST) return "ordinary";
  return cost < SLIP ? "inaccurate" : "slip";
}

export const playedAt = (game, { chances }, ply, explained) => ({
  ...explained,
  ply,
  mine: isMine(game, ply),
  before: chances[ply],
  after: chances[ply + 1],
});

function threatMet(fen, { san: played }, threat, { mine, before }) {
  if (!mine || !threat || /[x+]/.test(played) || before - threat.chance < REAL_THREAT) return null;
  const { san } = new Chess(passTurn(fen)).move({ ...toMove(threat.uci), promotion: "q" });
  return /[x#+]/.test(san) ? san : null;
}

export async function explainPlayed(engine, game, ply) {
  const fen = game.positions[ply];
  const move = { ...game.moves[ply], fen: game.positions[ply + 1] };
  const { threat, ...moment } = await explainTry(engine, { fen, move, mine: isMine(game, ply) });
  return { ply, ...moment, met: threatMet(fen, move, threat, moment) };
}
