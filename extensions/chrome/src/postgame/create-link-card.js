import { SHORTEST_GAME } from "@insights/board.js";
import { encodeGame } from "@insights/pack-game.js";
import { canRequestCards } from "@/postgame/request-card.js";
import { isInstalled } from "@/shared/installed.js";

const linkTo = ({ site, id }, details) => ({
  isLink: true,
  address: `${import.meta.env.VITE_SITE_URL}/${site}/${id}#${details}`,
});

export const createLinkCard = ({ side, ...game }) => linkTo(game, `side=${side}`);

export async function createCardAfterAnUpdate({ moves, clocks, timeControl = null, ...game }) {
  if (canRequestCards() || moves.length < SHORTEST_GAME || !(await isInstalled())) return null;
  const line = moves.map((uci, ply) => ({ uci, clock: clocks?.[ply] ?? null }));
  return linkTo(game, encodeGame({ ...game, timeControl, moves: line }));
}
