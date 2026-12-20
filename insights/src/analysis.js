import { Chess } from "chess.js";
import { opposite } from "./board.js";
import { accuracyOf, winningChance } from "./chances.js";
import { explainMove, isConcrete } from "./explain.js";
import { isMine } from "./game.js";
import { findMoments, findSwings, levelOf, tellStory } from "./story.js";

export const NODES = { read: 10_000, recheck: 100_000, reason: 400_000, threat: 100_000 };
const RECHECKED_SWING = 8;
const MOST_RECHECKED = 6;
const MOST_RETELLINGS = 3;

export async function readGame(game, engine, { nodes = NODES.read, onPosition } = {}) {
  const evaluations = [];
  for (const fen of game.positions) {
    evaluations.push(await evaluatePosition(engine, fen, nodes));
    onPosition?.({ read: evaluations.length, total: game.positions.length, chances: chancesOf(game, evaluations) });
  }
  return evaluations;
}

export async function analyseGame(game, engine, { onUpdate = () => {} } = {}) {
  const evaluations = await readGame(game, engine, {
    onPosition: (progress) => onUpdate({ phase: "reading", ...progress }),
  });
  await recheckSwings(game, engine, evaluations);

  const explanations = new Map();
  const explain = async (ply) => {
    if (!explanations.has(ply)) explanations.set(ply, await explainPly(game, engine, evaluations, ply));
    return explanations.get(ply);
  };

  let story = tellStory(game, chancesOf(game, evaluations));
  for (let i = 0; i < MOST_RETELLINGS && story.turn !== null && !explanations.has(story.turn); i++) {
    await explain(story.turn);
    story = tellStory(game, chancesOf(game, evaluations));
  }
  const level = levelOf(game.players?.you.rating ?? null);
  const describe = (isComplete) => {
    const chances = chancesOf(game, evaluations);
    return {
      phase: isComplete ? "complete" : "explaining",
      story,
      level,
      chances,
      accuracy: accuracyOfBoth(game, evaluations),
      moments: describeMoments(game, chances, story, explanations),
    };
  };
  onUpdate(describe(false));

  const moments = story.kind === "tooShort" ? [] : findMoments(game, chancesOf(game, evaluations), story, level);
  for (const ply of moments) {
    await explain(ply);
    onUpdate(describe(false));
  }
  const analysis = describe(true);
  onUpdate(analysis);
  return analysis;
}

export async function evaluatePosition(engine, fen, nodes) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { isCheckmate: true, mate: null, cp: null, pv: [] };
  if (chess.isDraw()) return { isDraw: true, mate: null, cp: 0, pv: [] };
  return engine.evaluate(fen, nodes);
}

const chanceForWhite = (evaluation, ply) =>
  ply % 2 === 0 ? winningChance(evaluation) : 100 - winningChance(evaluation);

export function chancesOf({ colour }, evaluations) {
  return evaluations.map((evaluation, ply) => {
    const white = chanceForWhite(evaluation, ply);
    return colour === "w" ? white : 100 - white;
  });
}

export function accuracyOfBoth(game, evaluations) {
  const yours = chancesOf(game, evaluations);
  return {
    you: accuracyOf(yours, (ply) => isMine(game, ply)),
    opponent: accuracyOf(
      yours.map((chance) => 100 - chance),
      (ply) => !isMine(game, ply),
    ),
  };
}

async function recheckSwings(game, engine, evaluations) {
  const plies = findSwings(chancesOf(game, evaluations))
    .filter(({ change }) => Math.abs(change) >= RECHECKED_SWING)
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, MOST_RECHECKED)
    .flatMap(({ ply }) => [ply, ply + 1]);
  for (const ply of new Set(plies)) {
    evaluations[ply] = await evaluatePosition(engine, game.positions[ply], NODES.recheck);
  }
}

async function explainPly(game, engine, evaluations, ply) {
  const [fen, next] = [game.positions[ply], game.positions[ply + 1]];
  const { san } = game.moves[ply];
  const evaluate = (position, nodes) => evaluatePosition(engine, position, nodes);

  const threat = await findThreat(engine, fen);
  const quick = explainMove({
    fen,
    san,
    before: await evaluate(fen, NODES.recheck),
    after: await evaluate(next, NODES.recheck),
    threat,
  });
  const before = await evaluate(fen, NODES.reason);
  const after = await evaluate(next, NODES.reason);
  evaluations[ply] = before;
  evaluations[ply + 1] = after;

  const careful = explainMove({ fen, san, before, after, threat });
  const isSure = isConcrete(quick) && isConcrete(careful);
  return isSure || !isConcrete(careful) ? careful : { ...careful, kind: "better" };
}

async function findThreat(engine, fen) {
  const chess = new Chess(fen);
  if (chess.inCheck()) return null;
  const [pieces, turn, castling, , halfmoves, fullmoves] = fen.split(" ");
  const passed = [pieces, opposite(turn), castling, "-", halfmoves, fullmoves].join(" ");
  return evaluatePosition(engine, passed, NODES.threat);
}

function describeMoments(game, chances, { turn }, explanations) {
  return Array.from(explanations, ([ply, reason]) => ({
    ply,
    mine: isMine(game, ply),
    isTurn: ply === turn,
    before: chances[ply],
    after: chances[ply + 1],
    reason,
  }))
    .filter(({ isTurn, reason }) => isTurn || reason.kind !== "notAMistake")
    .toSorted((a, b) => a.ply - b.ply);
}
