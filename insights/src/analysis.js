import { Chess } from "chess.js";
import { countFewWhoAvoid } from "./at-your-level.js";
import { findBestMove } from "./best-move.js";
import { passTurn, toMove, toUci } from "./board.js";
import { accuracyOf, winningChance } from "./chances.js";
import { agreeOn, explainMissedWin, explainMove, isConcrete, nameTarget } from "./explain.js";
import { isMine, SHORTEST_GAME } from "./game.js";
import { findHook, isAboutOneMove, isMissedPiece } from "./hook.js";
import { countPositions, followProgress } from "./progress.js";
import { findMoments, findRivals, findSwings, levelOf, tellStory } from "./story.js";

export const NODES = {
  read: 10_000,
  recheck: 100_000,
  threat: 100_000,
  reason: 400_000,
  settle: 1_000_000,
};
const mostToExplain = (moves) => ({ explain: 2 * moves * NODES.reason, dig: 2 * moves * NODES.settle });
const ANY_SWING = 8;
const FOUND_LATE = 20;
const SWING_FOR_A_STORY = 12;
const MOST_ROUNDS = 3;
const MOST_ALTERNATIVES = 5;
const MOST_RETELLINGS = 3;
const UNCLEAR = { low: 25, high: 75 };

async function readPositions(game, engine, onPosition) {
  const { positions } = game;
  const evaluations = Array(positions.length).fill(null);
  let read = 0;
  await Promise.all(
    positions.map(async (fen, ply) => {
      evaluations[ply] = await evaluatePosition(engine, fen, NODES.read);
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
    evaluate(fen, nodes, onLooked) {
      const question = `${nodes} ${fen}`;
      if (!answers.has(question)) answers.set(question, engine.evaluate(fen, nodes, onLooked));
      return answers.get(question);
    },
  };
}

export async function analyseGame(
  game,
  askedEngine,
  { onUpdate = () => {}, startsWithHook = false, focus = null, onlyTheStory = false, guessMoves = null } = {},
) {
  const counted = countPositions(askedEngine);
  const engine = rememberAnswers(counted);
  const tellReading = (progress) => onUpdate({ phase: "reading", looked: counted.looked(), ...progress });
  const evaluations = await readPositions(game, engine, tellReading);
  const total = evaluations.length;
  const nodesSpent = Array(total).fill(NODES.read);
  const learn = (ply, evaluation, nodes) => {
    if (nodes < nodesSpent[ply]) return;
    evaluations[ply] = evaluation;
    nodesSpent[ply] = nodes;
  };
  const progress = followProgress((step) =>
    tellReading({ read: total, total, chances: chancesOf(game, evaluations), ...step }),
  );
  const chancesNow = () => chancesOf(game, evaluations);
  const settleSwings = (least, startRound) =>
    recheckSwings(game, engine, { least, startRound }, { chancesNow, learn, nodesSpent, progress });
  await settleSwings(SWING_FOR_A_STORY, progress.startChecking);
  if (game.moves.length >= SHORTEST_GAME && isUnclear(chancesNow().at(-1))) {
    await settleTheEnd(game, engine, learn, progress);
  }

  const explanations = new Map();
  const avoiding = new Map();
  const explain = async (ply) => {
    if (!explanations.has(ply)) {
      const reason = await explainPly(game, engine, learn, ply, progress);
      explanations.set(ply, nameTarget(reason, game.positions[ply + 1]));
    }
    return explanations.get(ply);
  };

  async function settleStory() {
    let story = tellStory(game, chancesNow());
    for (let i = 0; i < MOST_RETELLINGS && story.kind !== "tooShort"; i++) {
      const contenders = [story.turn, ...findRivals(game, chancesNow(), story)];
      const unchecked = contenders.filter((ply) => ply !== null && !explanations.has(ply));
      if (unchecked.length === 0) break;
      progress.startExplaining(unchecked, mostToExplain(unchecked.length));
      await Promise.all(unchecked.map(explain));
      story = tellStory(game, chancesNow());
    }
    return story;
  }

  let story = await settleStory();
  if (story.kind === "outplayed") {
    await settleSwings(ANY_SWING, progress.startExplaining);
    story = await settleStory();
  }
  const best = await findBestMove(game, {
    story,
    chancesNow,
    findOther: (ply, mostAllowed) => findBestOther(engine, learn, game, ply, mostAllowed, progress),
    explain(ply) {
      if (!explanations.has(ply)) progress.startExplaining([ply], mostToExplain(1));
      return explain(ply);
    },
  });
  if (best) story = { ...story, best };
  if (story.turn !== null) await explain(story.turn);
  const level = levelOf(game.players?.you.rating ?? null);
  async function compareWithLevel(ply) {
    const { kind } = await explain(ply);
    if (!guessMoves || !isMine(game, ply) || kind === "notAMistake" || avoiding.has(ply)) return;
    const guesses = await guessMoves(game.positions.slice(0, ply + 1));
    if (!guesses) return;
    avoiding.set(ply, await findFewWhoAvoid(engine, game, ply, chancesNow(), guesses));
    onUpdate(describe(false));
  }
  const hook = await checkHook(game, engine, findHook(game));
  const shown = focus ?? (startsWithHook && isAboutOneMove(hook) ? hook.ply : null);
  const describe = (isComplete) => {
    const chances = chancesNow();
    return {
      phase: isComplete ? "complete" : "explaining",
      story,
      hook,
      level,
      chances,
      accuracy: accuracyOfBoth(game, evaluations),
      moments: describeMoments(game, chances, { turn: story.turn, shown }, { explanations, avoiding }),
    };
  };
  if (shown !== null && !explanations.has(shown)) {
    progress.startExplaining([shown], mostToExplain(1));
    await explain(shown);
  }
  progress.end();
  onUpdate(describe(false));

  if (!onlyTheStory && story.kind !== "tooShort") {
    if (story.turn !== null) await compareWithLevel(story.turn);
    const explainMoments = (chances, least) =>
      Promise.all(
        findMoments(game, chances, story, level)
          .filter((ply) => !explanations.has(ply) && Math.abs(chances[ply + 1] - chances[ply]) >= least)
          .map(async (ply) => {
            await explain(ply);
            onUpdate(describe(false));
          }),
      );
    await explainMoments(chancesNow(), ANY_SWING);
    await settleSwings(ANY_SWING, progress.startChecking);
    await explainMoments(chancesNow(), FOUND_LATE);
    await Promise.all(Array.from(explanations.keys(), compareWithLevel));
  }
  const analysis = describe(true);
  onUpdate(analysis);
  return analysis;
}

export async function evaluatePosition(engine, fen, nodes, onLooked) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { isCheckmate: true, mate: null, cp: null, pv: [] };
  if (chess.isDraw()) return { isDraw: true, mate: null, cp: 0, pv: [] };
  return engine.evaluate(fen, nodes, onLooked);
}

const chanceForWhite = (evaluation, ply) =>
  ply % 2 === 0 ? winningChance(evaluation) : 100 - winningChance(evaluation);

function chancesOf({ colour }, evaluations) {
  return evaluations.map((evaluation, ply) => {
    const white = chanceForWhite(evaluation, ply);
    return colour === "w" ? white : 100 - white;
  });
}

function accuracyOfBoth(game, evaluations) {
  const yours = chancesOf(game, evaluations);
  return {
    you: accuracyOf(yours, (ply) => isMine(game, ply)),
    opponent: accuracyOf(
      yours.map((chance) => 100 - chance),
      (ply) => !isMine(game, ply),
    ),
  };
}

const isUnclear = (chance) => chance > UNCLEAR.low && chance < UNCLEAR.high;

async function recheckSwings(
  { positions },
  engine,
  { least, startRound },
  { chancesNow, learn, nodesSpent, progress },
) {
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const swings = findSwings(chancesNow()).filter(({ change }) => Math.abs(change) >= least);
    const unsure = [...swings.flatMap(({ ply }) => [ply, ply + 1]), positions.length - 1];
    const plies = new Set(unsure.filter((ply) => nodesSpent[ply] < NODES.recheck));
    if (plies.size === 0) return;
    const checking = swings.filter(({ ply }) => plies.has(ply) || plies.has(ply + 1)).map(({ ply }) => ply);
    startRound(checking, { check: plies.size * NODES.recheck });
    await Promise.all(
      Array.from(plies, async (ply) => {
        const evaluation = await progress.watch("check", NODES.recheck, (onLooked) =>
          evaluatePosition(engine, positions[ply], NODES.recheck, onLooked),
        );
        learn(ply, evaluation, NODES.recheck);
      }),
    );
  }
}

async function findFewWhoAvoid(engine, { positions }, ply, chances, guesses) {
  const slip = { before: chances[ply], after: chances[ply + 1], played: positions[ply + 1] };
  let few = null;
  for (const nodes of [NODES.read, NODES.recheck]) {
    const chanceAfter = async (fen) => 100 - winningChance(await evaluatePosition(engine, fen, nodes));
    few = await countFewWhoAvoid(guesses, slip, chanceAfter);
    if (few === null) return null;
  }
  return few;
}

async function findBestOther(engine, learn, { positions, moves }, ply, mostAllowed, progress) {
  const others = new Chess(positions[ply]).moves({ verbose: true }).filter((move) => toUci(move) !== moves[ply].uci);
  progress.startExplaining([ply], {
    explain: others.length * NODES.read + (1 + MOST_ALTERNATIVES) * NODES.reason,
  });
  const evaluate = (fen, nodes) =>
    progress.watch("explain", nodes, (onLooked) => evaluatePosition(engine, fen, nodes, onLooked));
  const look = async (move, nodes) => ({ move, chance: 100 - winningChance(await evaluate(move.after, nodes)) });
  const quick = await Promise.all(others.map((move) => look(move, NODES.read)));
  const ranked = quick.toSorted((a, b) => b.chance - a.chance);
  const isTooClose = ranked.length > 0 && ranked[0].chance > mostAllowed;
  if (isTooClose) return ranked[0].chance;
  const closest = ranked.slice(0, MOST_ALTERNATIVES);
  const [played, ...looked] = await Promise.all([
    evaluate(positions[ply + 1], NODES.reason),
    ...closest.map(({ move }) => look(move, NODES.reason)),
  ]);
  learn(ply + 1, played, NODES.reason);
  return Math.max(0, ...[...looked, ...ranked.slice(MOST_ALTERNATIVES)].map(({ chance }) => chance));
}

async function settleTheEnd({ positions }, engine, learn, progress) {
  progress.startChecking([positions.length - 2], { check: NODES.settle });
  const evaluation = await progress.watch("check", NODES.settle, (onLooked) =>
    evaluatePosition(engine, positions.at(-1), NODES.settle, onLooked),
  );
  learn(positions.length - 1, evaluation, NODES.settle);
}

async function explainPly(game, engine, learn, ply, progress) {
  const [fen, next] = [game.positions[ply], game.positions[ply + 1]];
  const { san } = game.moves[ply];
  const evaluate = (position, nodes) => evaluatePosition(engine, position, nodes);
  const evaluateDeeply = (step, position, nodes) =>
    progress.watch(step, nodes, (onLooked) => evaluatePosition(engine, position, nodes, onLooked));

  const [threat, quickBefore, quickAfter, before, after] = await Promise.all([
    findThreat(engine, fen),
    evaluate(fen, NODES.recheck),
    evaluate(next, NODES.recheck),
    evaluateDeeply("explain", fen, NODES.reason),
    evaluateDeeply("explain", next, NODES.reason),
  ]);
  learn(ply, before, NODES.reason);
  learn(ply + 1, after, NODES.reason);

  const explain = (was, is) =>
    explainCostliest(engine, { fen, san, before: was, after: is, threat }, isMine(game, ply));
  const [quick, careful] = await Promise.all([explain(quickBefore, quickAfter), explain(before, after)]);
  const agreed = agreeOn(quick, careful);
  if (isConcrete(agreed)) return agreed;

  const [settledBefore, settledAfter] = await Promise.all([
    evaluateDeeply("dig", fen, NODES.settle),
    evaluateDeeply("dig", next, NODES.settle),
  ]);
  learn(ply, settledBefore, NODES.settle);
  learn(ply + 1, settledAfter, NODES.settle);
  const settled = await explain(settledBefore, settledAfter);
  const backed = agreeOn(careful, settled);
  return isConcrete(backed) || !isConcrete(quick) ? backed : agreeOn(quick, settled);
}

export async function explainTry(engine, { fen, move: { uci, san, fen: next }, mine }) {
  const [threat, quickBefore, quickAfter, before, after] = await Promise.all([
    findThreat(engine, fen),
    evaluatePosition(engine, fen, NODES.recheck),
    evaluatePosition(engine, next, NODES.recheck),
    evaluatePosition(engine, fen, NODES.reason),
    evaluatePosition(engine, next, NODES.reason),
  ]);
  const explain = (was, is) => explainMove({ fen, san, before: was, after: is, threat });
  const yours = (chance) => (mine ? chance : 100 - chance);
  return {
    mine,
    isEnginesChoice: before.pv[0] === uci,
    before: yours(winningChance(before)),
    after: yours(100 - winningChance(after)),
    reason: nameTarget(agreeOn(explain(quickBefore, quickAfter), explain(before, after)), next),
    line: after.pv,
    threat: threat?.pv?.length > 0 ? { uci: threat.pv[0], chance: yours(100 - winningChance(threat)) } : null,
  };
}

export async function explainCostliest(engine, question, mine, nodes = NODES.read) {
  const reason = explainMove(question);
  const missedWin = mine ? explainMissedWin(question) : null;
  if (!missedWin) return reason;
  const { bestUci, chanceBefore, chanceAfter } = missedWin;
  const chanceOtherwise = await findChanceWithout(engine, question.fen, bestUci, nodes);
  return chanceBefore - chanceOtherwise > chanceOtherwise - chanceAfter ? missedWin : reason;
}

async function findChanceWithout(engine, fen, uci, nodes) {
  const moves = new Chess(fen).moves({ verbose: true });
  const best = moves.find((move) => toUci(move) === uci);
  const isSameWin = ({ to }) => Boolean(best.captured) && to === best.to;
  const others = moves.filter((move) => move !== best && !isSameWin(move));
  const answers = await Promise.all(others.map(({ after }) => evaluatePosition(engine, after, nodes)));
  return Math.max(0, ...answers.map((answer) => 100 - winningChance(answer)));
}

async function findThreat(engine, fen, nodes = NODES.threat) {
  return new Chess(fen).inCheck() ? null : evaluatePosition(engine, passTurn(fen), nodes);
}

async function checkHook(game, engine, hook) {
  if (!isMissedPiece(hook)) return hook;
  const chess = new Chess(game.positions[hook.ply]);
  const { san } = chess.move({ ...toMove(hook.arrow), promotion: "q" });
  const mover = winningChance(await evaluatePosition(engine, chess.fen(), NODES.recheck));
  return { ...hook, capture: san, chance: game.moves[hook.ply].mine ? 100 - mover : mover };
}

function describeMoments(game, chances, { turn, shown }, { explanations, avoiding }) {
  return Array.from(explanations, ([ply, reason]) => ({
    ply,
    mine: isMine(game, ply),
    isTurn: ply === turn,
    isOnCard: ply === shown,
    before: chances[ply],
    after: chances[ply + 1],
    reason,
    ...(avoiding.has(ply) && { avoiding: avoiding.get(ply) }),
  }))
    .filter(({ isTurn, isOnCard, reason }) => isTurn || isOnCard || reason.kind !== "notAMistake")
    .toSorted((a, b) => a.ply - b.ply);
}
