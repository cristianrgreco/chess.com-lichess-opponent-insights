import { Chess } from "chess.js";
import { explainTry } from "@insights/analysis.js";
import { passTurn, toMove } from "@insights/board.js";
import { isMine } from "@insights/game.js";

const GOOD_ENOUGH = 5;
const SLIP = 10;
const REAL_THREAT = 15;

export function verdictOf({ mine, before, after }) {
  const cost = Math.round(mine ? before : after) - Math.round(mine ? after : before);
  if (cost < GOOD_ENOUGH) return "good";
  return cost < SLIP ? "fine" : "slip";
}

export const playedAt = (game, { chances }, ply, explained) => ({
  ...explained,
  ply,
  mine: isMine(game, ply),
  before: chances[ply],
  after: chances[ply + 1],
});

function threatMet(fen, { san: played }, threat, { mine, before }) {
  if (!threat || played.includes("x") || (mine ? before - threat.chance : threat.chance - before) < REAL_THREAT)
    return null;
  const { san } = new Chess(passTurn(fen)).move({ ...toMove(threat.uci), promotion: "q" });
  return /[x#+]/.test(san) ? san : null;
}

export async function explainPlayed(engine, game, ply) {
  const fen = game.positions[ply];
  const move = { ...game.moves[ply], fen: game.positions[ply + 1] };
  const { threat, ...moment } = await explainTry(engine, { fen, move, mine: isMine(game, ply) });
  return { ply, ...moment, met: threatMet(fen, move, threat, moment) };
}
