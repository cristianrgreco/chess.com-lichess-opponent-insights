import { PIECE_VALUES } from "@insights/board.js";
import { Chess } from "chess.js";

const isCheck = (san) => /[+#]$/.test(san ?? "");
const isPromotion = (san) => san.includes("=");
const isForcing = (san) => isCheck(san) || Boolean(san?.includes("x"));

function attacksSomething(fen, san) {
  const [before, after] = [new Chess(fen), new Chess(fen)];
  const { color } = after.move(san);
  const isNew = (square) => (from) => !before.attackers(square, color).includes(from);
  return after
    .board()
    .flat()
    .some((piece) => piece && piece.color !== color && after.attackers(piece.square, color).some(isNew(piece.square)));
}

const adviceOnTactic = (whose, fen, san, isDiscovery) => {
  if (isDiscovery) return `${whose}Discovery`;
  if (isForcing(san)) return `${whose}Forcing`;
  return attacksSomething(fen, san) ? `${whose}Attacks` : null;
};
const yourTactic = ({ isDiscovery, best }, fen) => adviceOnTactic("your", fen, best, isDiscovery);
const theirTactic = ({ isDiscovery, reply }, fen, next) =>
  isPromotion(reply) ? "threat" : adviceOnTactic("their", next, reply, isDiscovery);
const nearYourKing = ({ reply }) => (isCheck(reply) ? "king" : "kingSafety");

function isFree(fen, [best, answer]) {
  const chess = new Chess(fen);
  const { to, captured } = chess.move(best);
  if (chess.moves({ verbose: true }).some((move) => move.to === to)) return false;
  const takenElsewhere = answer && chess.move(answer).captured;
  return !takenElsewhere || PIECE_VALUES[takenElsewhere] < PIECE_VALUES[captured];
}

const LEVEL = 45;

const AFTER_A_MOVE = {
  pieceMovedIntoDanger: () => "danger",
  pieceLeft: () => "danger",
  ignoredThreat: () => "threat",
  ignoredMaterialThreat: () => "threat",
  losesMaterial: theirTactic,
  allowsSacrifice: theirTactic,
  fork: () => "fork",
  trapped: () => "escape",
  allowsMate: (reason) => (reason.moves === 1 ? "checks" : nearYourKing(reason)),
  kingAttack: nearYourKing,
  perpetualCheck: nearYourKing,
  missesPiece: ({ bestMoves }, fen) => (isFree(fen, bestMoves) ? "free" : "yourForcing"),
  missesMaterial: yourTactic,
  missesSacrifice: yourTactic,
  missesMate: ({ best }) => (isCheck(best) ? "mate" : null),
  stalemate: (reason, fen, next) => (new Chess(next).isStalemate() ? "stalemate" : null),
};

const AFTER_A_STORY = {
  outOfTimeAhead: () => "clock",
  savedByClock: (chance) => (chance < LEVEL ? "theirClock" : "theirClockLevel"),
  resignedEven: () => "resign",
  resignedNoTime: () => "clock",
  lostUnexplained: () => "unexplained",
  outplayed: () => "outplayed",
};

export const storyAdviceOf = ({ story, chances }) => AFTER_A_STORY[story.kind]?.(chances.at(-1)) ?? null;

export const adviceOf = ({ positions }, { ply, reason }) =>
  AFTER_A_MOVE[reason.kind]?.(reason, positions[ply], positions[ply + 1]) ?? null;
