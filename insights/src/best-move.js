import { isMine } from "./game.js";

const GIFT = 15;
const KEPT = 5;
const ONLY_MOVE = 10;
const MOST_TRIED = 3;
const LOSING = 20;
const ABOUT_THE_END = [
  "theyRanOutFirst",
  "losingButTheyRanOut",
  "theyGaveUp",
  "theyResignedEven",
  "wonBehind",
  "wonLevel",
];

export const isKept = (chances, ply) => ply + 1 < chances.length && chances[ply] - chances[ply + 1] < KEPT;

function findChancesTaken(game, chances, { kind, headline }) {
  const isFromTheStoryOn = (ply) => kind !== "comeback" || chances.slice(ply + 1).every((chance) => chance > LOSING);
  if (game.result !== "won" || !headline || ABOUT_THE_END.includes(headline.kind)) return [];
  const gained = (ply) => chances[ply + 1] - chances[ply];
  return Array.from(game.moves.keys())
    .filter((ply) => !isMine(game, ply) && gained(ply) >= GIFT && isKept(chances, ply + 1))
    .filter(isFromTheStoryOn)
    .toSorted((a, b) => gained(b) - gained(a))
    .slice(0, MOST_TRIED);
}

export async function findBestMove(game, { story, chancesNow, findOther, explain }) {
  for (const ply of findChancesTaken(game, chancesNow(), story)) {
    const other = await findOther(ply + 1);
    const isOnlyMove = () => chancesNow()[ply + 1] - other >= ONLY_MOVE && isKept(chancesNow(), ply + 1);
    if (!isOnlyMove()) continue;
    const { kind, replyUci } = await explain(ply);
    if (kind !== "notAMistake" && replyUci === game.moves[ply + 1].uci && isOnlyMove()) return { ply, other };
  }
  return null;
}
