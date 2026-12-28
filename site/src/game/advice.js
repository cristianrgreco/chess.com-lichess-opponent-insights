import { Chess } from "chess.js";

const isCheck = (san) => /[+#]$/.test(san ?? "");
const isForcing = (san) => isCheck(san) || Boolean(san?.includes("x"));

const yourTactic = ({ isDiscovery, best }) =>
  isDiscovery ? "yourDiscovery" : isForcing(best) ? "yourForcing" : "yourAttacks";
const theirTactic = ({ isDiscovery, reply }) =>
  isDiscovery ? "theirDiscovery" : isForcing(reply) ? "theirForcing" : "theirAttacks";
const nearYourKing = ({ reply }) => (isCheck(reply) ? "king" : "kingSafety");

function isFree(fen, san) {
  const chess = new Chess(fen);
  const { to } = chess.move(san);
  return chess.moves({ verbose: true }).every((move) => move.to !== to);
}

const LEVEL = 45;

const AFTER_A_MOVE = {
  pieceMovedIntoDanger: () => "danger",
  pieceLeft: () => "danger",
  ignoredThreat: () => "threat",
  ignoredMaterialThreat: () => "threat",
  ignoredMateThreat: () => "threat",
  losesMaterial: theirTactic,
  allowsSacrifice: theirTactic,
  fork: () => "fork",
  trapped: () => "escape",
  allowsMate: (reason) => (reason.moves === 1 ? "checks" : nearYourKing(reason)),
  kingAttack: nearYourKing,
  perpetualCheck: nearYourKing,
  missesPiece: ({ best }, fen) => (isFree(fen, best) ? "free" : "yourForcing"),
  missesMaterial: yourTactic,
  missesSacrifice: yourTactic,
  missesMate: ({ best }) => (isCheck(best) ? "mate" : null),
  stalemate: (reason, fen, next) => (new Chess(next).isStalemate() ? "stalemate" : null),
};

const AFTER_A_STORY = {
  outOfTimeAhead: () => "clock",
  savedByClock: (chance) => (chance < LEVEL ? "theirClock" : "theirClockLevel"),
  resignedEven: () => "resign",
  lostUnexplained: () => "unexplained",
  outplayed: () => "outplayed",
};

export const storyAdviceOf = ({ story, chances }) => AFTER_A_STORY[story.kind]?.(chances.at(-1)) ?? null;

export const adviceOf = ({ positions }, { ply, reason }) =>
  AFTER_A_MOVE[reason.kind]?.(reason, positions[ply], positions[ply + 1]) ?? null;
