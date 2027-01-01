import { Chess } from "chess.js";
import { opposite, PIECE_VALUES, toMove } from "./board.js";
import { isMine } from "./game.js";

const GIFT = 15;
const KEPT = 5;
const ONLY_MOVE = 10;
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
  const isWorthAsMuch = PIECE_VALUES[captured] >= PIECE_VALUES[piece];
  return isTakingBack || (captured !== "p" && (isForFree || isWorthAsMuch));
}

function tookTheChance(game, chances, { headline, turn: ply }) {
  if (game.result !== "won" || ply === null || isMine(game, ply) || ABOUT_THE_END.includes(headline.kind)) return false;
  const isKeptForGood = Math.min(...chances.slice(ply + 1)) > Math.max(LOSING, chances[ply]);
  const isGift = chances[ply + 1] - chances[ply] >= GIFT;
  return isGift && isKept(chances, ply + 1) && isKeptForGood && !isObvious(game, ply + 1);
}

export async function findBestMove(game, { story, chancesNow, findOther, explain }) {
  if (!tookTheChance(game, chancesNow(), story)) return null;
  const { turn: ply } = story;
  const mostAllowed = () => chancesNow()[ply + 1] - ONLY_MOVE;
  const other = await findOther(ply + 1, mostAllowed());
  const isOnlyMove = () => other <= mostAllowed() && isKept(chancesNow(), ply + 1);
  if (!isOnlyMove()) return null;
  const { kind, replyUci } = await explain(ply);
  const isTheAnswer = kind !== "notAMistake" && replyUci === game.moves[ply + 1].uci;
  return isTheAnswer && isOnlyMove() ? { ply, other } : null;
}
