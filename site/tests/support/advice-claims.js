import { Chess } from "chess.js";
import { materialBalance } from "../../../insights/src/board.js";
import { adviceOf, storyAdviceOf } from "../../src/game/advice.js";

const LEVEL = 45;

const isCheck = (san) => /[+#]$/.test(san);
const isForcing = (san) => isCheck(san) || san.includes("x");

function isTakenBack(fen, san) {
  const chess = new Chess(fen);
  const { to } = chess.move(san);
  return chess.moves({ verbose: true }).some((move) => move.to === to);
}

function gainAfter(fen, moves) {
  const chess = new Chess(fen);
  const mover = chess.turn();
  for (const san of moves) chess.move(san);
  return materialBalance(chess.fen(), mover) - materialBalance(fen, mover);
}

const CLAIMS = {
  danger: ({ reply }) => reply.includes("x"),
  threat: ({ reply, threat }) => reply === threat || reply.includes("="),
  free: ({ best, bestMoves }, fen) => !isTakenBack(fen, best) && gainAfter(fen, bestMoves.slice(0, 2)) > 0,
  fork: ({ targets }) => targets.length === 2,
  escape: ({ reply }) => !isForcing(reply),
  checks: ({ reply }) => reply.endsWith("#"),
  king: ({ reply }) => isCheck(reply),
  kingSafety: ({ reply }) => !isCheck(reply),
  mate: ({ best }) => isCheck(best),
  yourForcing: ({ best }) => isForcing(best),
  theirForcing: ({ reply }) => isForcing(reply),
  yourAttacks: ({ best }) => !isForcing(best),
  theirAttacks: ({ reply }) => !isForcing(reply),
  yourDiscovery: ({ isDiscovery }) => isDiscovery,
  theirDiscovery: ({ isDiscovery }) => isDiscovery,
  stalemate: ({ reply }) => reply === null,
};

const STORY_CLAIMS = {
  theirClock: (chance) => chance < LEVEL,
  theirClockLevel: (chance) => chance >= LEVEL,
};

export const ADVICE_ON_MOVES = Object.keys(CLAIMS);

export function checkAdvice(game, analysis) {
  const onStory = storyAdviceOf(analysis);
  const isStoryWrong = STORY_CLAIMS[onStory]?.(analysis.chances.at(-1)) === false;
  const wrong = analysis.moments
    .filter(({ mine }) => mine)
    .flatMap((moment) => {
      const advice = adviceOf(game, moment);
      if (!advice || CLAIMS[advice](moment.reason, game.positions[moment.ply])) return [];
      return [`"next_${advice}" doesn't fit ${game.moves[moment.ply].san} (ply ${moment.ply})`];
    });
  return isStoryWrong ? [`"next_${onStory}" doesn't fit the final position`, ...wrong] : wrong;
}
