import { isMine } from "./game.js";

const GIFT = 15;
const KEPT = 5;
const ONLY_MOVE = 10;
const MOST_TRIED = 3;
const ABOUT_THE_END = ["theyRanOutFirst", "losingButTheyRanOut", "theyGaveUp", "theyResignedEven", "wonBehind", "wonLevel"];

const hasTakenIt = (chances, ply) => ply + 2 < chances.length && chances[ply + 1] - chances[ply + 2] < KEPT;

export function findChancesTaken(game, chances, { headline }) {
  if (game.result !== "won" || !headline || ABOUT_THE_END.includes(headline.kind)) return [];
  const gained = (ply) => chances[ply + 1] - chances[ply];
  return Array.from(game.moves.keys())
    .filter((ply) => !isMine(game, ply) && gained(ply) >= GIFT && hasTakenIt(chances, ply))
    .toSorted((a, b) => gained(b) - gained(a))
    .slice(0, MOST_TRIED);
}

export async function findBestMove(game, { plies, findOther, explain, chancesNow }) {
  const tried = await Promise.all(plies.map(async (ply) => ({ ply, other: await findOther(ply + 1) })));
  const margin = ({ ply, other }) => chancesNow()[ply + 1] - other;
  const isStillBest = async (candidate) => {
    const reason = await explain(candidate.ply);
    const isFirstChoice = reason.kind !== "notAMistake" && reason.replyUci === game.moves[candidate.ply + 1].uci;
    return isFirstChoice && margin(candidate) >= ONLY_MOVE && hasTakenIt(chancesNow(), candidate.ply);
  };
  for (const candidate of tried.toSorted((a, b) => margin(b) - margin(a))) {
    if (margin(candidate) < ONLY_MOVE) return null;
    if (await isStillBest(candidate)) return candidate;
  }
  return null;
}
