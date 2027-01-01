import { Chess } from "chess.js";
import { countWhoAvoid, findShareSlipping } from "./at-your-level.js";
import { findBestMove } from "./best-move.js";
import { passTurn, toMove, toUci } from "./board.js";
import { accuracyOf, winningChance } from "./chances.js";
import { agreeOn, explainMissedWin, explainMove, isConcrete } from "./explain.js";
import { isMine, SHORTEST_GAME } from "./game.js";
import { findHook, isAboutOneMove, isMissedPiece } from "./hook.js";
import { countPositions, followProgress } from "./progress.js";
import { findSpotted } from "./spotted.js";
import { findMoments, findRivals, findSwings, levelOf, tellStory } from "./story.js";

export const NODES = { read: 10_000, recheck: 100_000, reason: 400_000, settle: 1_000_000, threat: 100_000 };
const mostToExplain = (moves) => ({ explain: 2 * moves * NODES.reason, dig: 2 * moves * NODES.settle });
const RECHECKED_SWING = 8;
const MOST_RECHECKED = 6;
const MOST_ALTERNATIVES = 2;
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
  await recheckSwings(game, engine, chancesOf(game, evaluations), learn, progress);
  if (game.moves.length >= SHORTEST_GAME && isUnclear(chancesOf(game, evaluations).at(-1))) {
    await settleTheEnd(game, engine, learn, progress);
  }

  const explanations = new Map();
  const avoiding = new Map();
  const explain = async (ply) => {
    if (!explanations.has(ply)) explanations.set(ply, await explainPly(game, engine, learn, ply, progress));
    return explanations.get(ply);
  };

  async function settleStory() {
    let story = tellStory(game, chancesOf(game, evaluations));
    for (let i = 0; i < MOST_RETELLINGS && story.kind !== "tooShort"; i++) {
      const contenders = [story.turn, ...findRivals(game, chancesOf(game, evaluations), story)];
      const unchecked = contenders.filter((ply) => ply !== null && !explanations.has(ply));
      if (unchecked.length === 0) break;
      progress.startExplaining(unchecked, mostToExplain(unchecked.length));
      await Promise.all(unchecked.map(explain));
      story = tellStory(game, chancesOf(game, evaluations));
    }
    return story;
  }
  const settleTheRest = () =>
    recheckTheRest(game, engine, chancesOf(game, evaluations), { learn, nodesSpent, progress });

  let spotted = [];
  let story = await settleStory();
  if (story.kind === "outplayed") {
    await settleTheRest();
    story = await settleStory();
  }
  const best = await findBestMove(game, {
    story,
    chancesNow: () => chancesOf(game, evaluations),
    findOther: (ply) => findBestOther(engine, game, ply, progress),
    explain(ply) {
      if (!explanations.has(ply)) progress.startExplaining([ply], mostToExplain(1));
      return explain(ply);
    },
  });
  if (best) story = { ...story, turn: best.ply, best };
  if (story.turn !== null) await explain(story.turn);
  const level = levelOf(game.players?.you.rating ?? null);
  const shareSlipping = async (ply, drop) => {
    const guesses = await guessMoves(game.positions.slice(0, ply + 1));
    const chanceAfter = async (fen) => 100 - winningChance(await evaluatePosition(engine, fen, NODES.read));
    return guesses && findShareSlipping(guesses, drop, chanceAfter);
  };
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
      moments: describeMoments(game, chances, { turn: story.turn, shown }, { explanations, avoiding }),
      spotted,
    };
  };
  if (shown !== null && !explanations.has(shown)) {
    progress.startExplaining([shown], mostToExplain(1));
    await explain(shown);
  }
  progress.end();
  onUpdate(describe(false));

  if (!onlyTheStory && story.kind !== "tooShort") {
    const moments = findMoments(game, chancesOf(game, evaluations), story, level);
    await Promise.all(
      Array.from(new Set([...explanations.keys(), ...moments]), async (ply) => {
        const { kind } = await explain(ply);
        if (guessMoves && isMine(game, ply) && kind !== "notAMistake") {
          const slipping = await shareSlipping(ply, findDrop(chancesOf(game, evaluations), ply));
          if (slipping !== null) avoiding.set(ply, countWhoAvoid(game, slipping));
        }
        onUpdate(describe(false));
      }),
    );
    await settleTheRest();
    if (guessMoves) {
      spotted = await findSpotted(game, {
        chances: chancesOf(game, evaluations),
        findThreat: (fen, nodes) => findThreat(engine, fen, nodes),
        nodesToThreaten: [NODES.read, NODES.threat],
        findShareSlipping: shareSlipping,
      });
    }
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

async function recheckSwings(game, engine, chances, learn, progress) {
  const plies = findSwings(chances)
    .filter(({ change }) => Math.abs(change) >= RECHECKED_SWING)
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, MOST_RECHECKED)
    .map(({ ply }) => ply);
  const positions = new Set([...plies.flatMap((ply) => [ply, ply + 1]), chances.length - 1]);
  progress.startChecking(plies, { check: positions.size * NODES.recheck });
  await Promise.all(
    Array.from(positions, async (ply) => {
      const evaluation = await progress.watch("check", NODES.recheck, (onLooked) =>
        evaluatePosition(engine, game.positions[ply], NODES.recheck, onLooked),
      );
      learn(ply, evaluation, NODES.recheck);
    }),
  );
}

async function recheckTheRest({ positions }, engine, chances, { learn, nodesSpent, progress }) {
  const swings = findSwings(chances)
    .map(({ ply, change }) => ({ ply, change, unsure: [ply, ply + 1].filter((at) => nodesSpent[at] < NODES.recheck) }))
    .filter(({ change, unsure }) => Math.abs(change) >= RECHECKED_SWING && unsure.length > 0);
  if (swings.length === 0) return;
  const plies = new Set(swings.flatMap(({ unsure }) => unsure));
  progress.startChecking(
    swings.map(({ ply }) => ply),
    { check: plies.size * NODES.recheck },
  );
  await Promise.all(
    Array.from(plies, async (ply) => {
      const evaluation = await progress.watch("check", NODES.recheck, (onLooked) =>
        evaluatePosition(engine, positions[ply], NODES.recheck, onLooked),
      );
      learn(ply, evaluation, NODES.recheck);
    }),
  );
}

const findDrop = (chances, ply) => ({ before: chances[ply], after: chances[ply + 1] });

async function findBestOther(engine, { positions, moves }, ply, progress) {
  const others = new Chess(positions[ply]).moves({ verbose: true }).filter((move) => toUci(move) !== moves[ply].uci);
  progress.startChecking([ply], { check: others.length * NODES.read + MOST_ALTERNATIVES * NODES.recheck });
  const chanceAfter = async ({ after }, nodes) =>
    100 -
    winningChance(await progress.watch("check", nodes, (onLooked) => evaluatePosition(engine, after, nodes, onLooked)));
  const chances = await Promise.all(others.map((move) => chanceAfter(move, NODES.read)));
  const closest = others
    .map((move, i) => ({ move, chance: chances[i] }))
    .toSorted((a, b) => b.chance - a.chance)
    .slice(0, MOST_ALTERNATIVES);
  return Math.max(0, ...(await Promise.all(closest.map(({ move }) => chanceAfter(move, NODES.recheck)))));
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
    reason: agreeOn(explain(quickBefore, quickAfter), explain(before, after)),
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
