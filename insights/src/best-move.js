import { Chess } from "chess.js";
import { opposite, PIECE_VALUES, toMove } from "./board.js";
import { isMine } from "./game.js";

const GIFT = 15;
const KEPT = 5;
const ONLY_MOVE = 10;
const MOST_TRIED = 3;
const LOSING = 20;
const A_REAL_CHOICE = 5;
const ABOUT_THE_END = [
  "theyRanOutFirst",
  "losingButTheyRanOut",
  "theyGaveUp",
  "theyResignedEven",
  "wonBehind",
  "wonLevel",
];

const isKept = (chances, ply) => ply + 1 < chances.length && chances[ply] - chances[ply + 1] < KEPT;

export function isObvious({ positions, moves }, ply) {
  const chess = new Chess(positions[ply]);
  if (chess.moves().length < A_REAL_CHOICE) return true;
  const { to, piece, captured, color } = chess.move(toMove(moves[ply].uci));
  if (!captured) return false;
  const isTakingBack = moves[ply - 1].san.includes("x") && moves[ply - 1].uci.slice(2, 4) === to;
  const isForFree = chess.attackers(to, opposite(color)).length === 0;
  const isBigger = PIECE_VALUES[captured] > PIECE_VALUES[piece];
  return isTakingBack || (captured !== "p" && (isForFree || isBigger));
}

function findChancesTaken(game, chances, { headline }) {
  const isKeptForGood = (ply) => Math.min(...chances.slice(ply + 1)) > Math.max(LOSING, chances[ply]);
  if (game.result !== "won" || !headline || ABOUT_THE_END.includes(headline.kind)) return [];
  const gained = (ply) => chances[ply + 1] - chances[ply];
  return Array.from(game.moves.keys())
    .filter((ply) => !isMine(game, ply) && gained(ply) >= GIFT && isKept(chances, ply + 1))
    .filter((ply) => isKeptForGood(ply) && !isObvious(game, ply + 1))
    .toSorted((a, b) => gained(b) - gained(a))
    .slice(0, MOST_TRIED);
}

export async function findBestMove(game, { story, chancesNow, findOther, explain }) {
  for (const ply of findChancesTaken(game, chancesNow(), story)) {
    const mostAllowed = () => chancesNow()[ply + 1] - ONLY_MOVE;
    const other = await findOther(ply + 1, mostAllowed());
    const isOnlyMove = () => other <= mostAllowed() && isKept(chancesNow(), ply + 1);
    if (!isOnlyMove()) continue;
    const { kind, replyUci } = await explain(ply);
    if (kind !== "notAMistake" && replyUci === game.moves[ply + 1].uci && isOnlyMove()) return { ply, other };
  }
  return null;
}
