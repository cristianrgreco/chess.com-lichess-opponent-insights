import { Chess } from "chess.js";
import { opposite, toMove } from "./board.js";
import { accuracyOf, winningChance } from "./chances.js";
import { agreeOn, explainMove, isConcrete } from "./explain.js";
import { isMine } from "./game.js";
import { findHook, isAboutOneMove, isMissedPiece } from "./hook.js";
import { findMoments, findRivals, findSwings, levelOf, tellStory } from "./story.js";

export const NODES = { read: 10_000, recheck: 100_000, reason: 400_000, settle: 1_000_000, threat: 100_000 };
const RECHECKED_SWING = 8;
const MOST_RECHECKED = 6;
const MOST_RETELLINGS = 3;

export async function readGame(game, engine, { nodes = NODES.read, onPosition = () => {} } = {}) {
  const { positions } = game;
  const evaluations = Array(positions.length).fill(null);
  let read = 0;
  await Promise.all(
    positions.map(async (fen, ply) => {
      evaluations[ply] = await evaluatePosition(engine, fen, nodes);
      const firstUnread = evaluations.indexOf(null);
      const next = firstUnread < 0 ? positions.length : firstUnread;
      if (next === read) return;
      read = next;
      onPosition({ read, total: positions.length, chances: chancesOf(game, evaluations.slice(0, read)) });
    }),
  );
  return evaluations;
}

function rememberAnswers(engine) {
  const answers = new Map();
  return {
    evaluate(fen, nodes) {
      const question = `${nodes} ${fen}`;
      if (!answers.has(question)) answers.set(question, engine.evaluate(fen, nodes));
      return answers.get(question);
    },
  };
}

export async function analyseGame(
  game,
  askedEngine,
  { onUpdate = () => {}, startsWithHook = false, focus = null, onlyTheStory = false } = {},
) {
  const engine = rememberAnswers(askedEngine);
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
  for (let i = 0; i < MOST_RETELLINGS && story.kind !== "tooShort"; i++) {
    const contenders = [story.turn, ...findRivals(game, chancesOf(game, evaluations), story)];
    const unchecked = contenders.filter((ply) => ply !== null && !explanations.has(ply));
    if (unchecked.length === 0) break;
    await Promise.all(unchecked.map(explain));
    story = tellStory(game, chancesOf(game, evaluations));
  }
  const level = levelOf(game.players?.you.rating ?? null);
  const hook = await checkHook(game, engine, findHook(game));
  const shown = focus ?? (startsWithHook && isAboutOneMove(hook) ? hook.ply : null);
  const describe = (isComplete) => {
    const chances = chancesOf(game, evaluations);
    return {
      phase: isComplete ? "complete" : "explaining",
      story,
      hook,
      level,
      chances,
      accuracy: accuracyOfBoth(game, evaluations),
      moments: describeMoments(game, chances, { turn: story.turn, shown }, explanations),
    };
  };
  if ((startsWithHook || focus !== null) && shown !== null) await explain(shown);
  onUpdate(describe(false));

  const isStoryOnly = onlyTheStory || story.kind === "tooShort";
  const moments = isStoryOnly ? [] : findMoments(game, chancesOf(game, evaluations), story, level);
  await Promise.all(
    Array.from(new Set(shown === null ? moments : [shown, ...moments]), async (ply) => {
      await explain(ply);
      onUpdate(describe(false));
    }),
  );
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
  await Promise.all(
    Array.from(new Set(plies), async (ply) => {
      evaluations[ply] = await evaluatePosition(engine, game.positions[ply], NODES.recheck);
    }),
  );
}

async function explainPly(game, engine, evaluations, ply) {
  const [fen, next] = [game.positions[ply], game.positions[ply + 1]];
  const { san } = game.moves[ply];
  const evaluate = (position, nodes) => evaluatePosition(engine, position, nodes);

  const [threat, quickBefore, quickAfter, before, after] = await Promise.all([
    findThreat(engine, fen),
    evaluate(fen, NODES.recheck),
    evaluate(next, NODES.recheck),
    evaluate(fen, NODES.reason),
    evaluate(next, NODES.reason),
  ]);
  evaluations[ply] = before;
  evaluations[ply + 1] = after;

  const quick = explainMove({ fen, san, before: quickBefore, after: quickAfter, threat });
  const careful = explainMove({ fen, san, before, after, threat });
  const agreed = agreeOn(quick, careful);
  if (isConcrete(agreed)) return agreed;

  const [settledBefore, settledAfter] = await Promise.all([evaluate(fen, NODES.settle), evaluate(next, NODES.settle)]);
  evaluations[ply] = settledBefore;
  evaluations[ply + 1] = settledAfter;
  const settled = explainMove({ fen, san, before: settledBefore, after: settledAfter, threat });
  const backed = agreeOn(careful, settled);
  return isConcrete(backed) || !isConcrete(quick) ? backed : agreeOn(quick, settled);
}

async function findThreat(engine, fen) {
  const chess = new Chess(fen);
  if (chess.inCheck()) return null;
  const [pieces, turn, castling, , halfmoves, fullmoves] = fen.split(" ");
  const passed = [pieces, opposite(turn), castling, "-", halfmoves, fullmoves].join(" ");
  return evaluatePosition(engine, passed, NODES.threat);
}

async function checkHook(game, engine, hook) {
  if (!isMissedPiece(hook)) return hook;
  const chess = new Chess(game.positions[hook.ply]);
  const { san } = chess.move({ ...toMove(hook.arrow), promotion: "q" });
  const mover = winningChance(await evaluatePosition(engine, chess.fen(), NODES.recheck));
  return { ...hook, capture: san, chance: game.moves[hook.ply].mine ? 100 - mover : mover };
}

function describeMoments(game, chances, { turn, shown }, explanations) {
  return Array.from(explanations, ([ply, reason]) => ({
    ply,
    mine: isMine(game, ply),
    isTurn: ply === turn,
    isOnCard: ply === shown,
    before: chances[ply],
    after: chances[ply + 1],
    reason,
  }))
    .filter(({ isTurn, isOnCard, reason }) => isTurn || isOnCard || reason.kind !== "notAMistake")
    .toSorted((a, b) => a.ply - b.ply);
}
