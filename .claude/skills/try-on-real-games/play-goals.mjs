import { createRequire } from "node:module";
import path from "node:path";
import { REPO } from "./open-code.mjs";

const ATTEMPTS = 3;
const BIG_MISTAKE = 20;
const MOST_TAKEN_BACK = 3;
const TAKES_BACK = 0.7;

export async function preparePlaying(load) {
  const { Chess } = createRequire(path.join(REPO, "site/package.json"))("chess.js");
  const [playOut, opponent, { isReachable }, { winningChance }, { toMove }] = await Promise.all([
    load("site/src/library/play-out.js"),
    load("site/src/library/opponent.js"),
    load("site/src/library/reachable.js"),
    load("insights/src/chances.js"),
    load("insights/src/board.js"),
  ]);
  const { chanceWhenOver, countDecided, endOf, isGoodEnd, opponentRating, positionWithPath } = playOut;
  const { CANDIDATES, CHANCE_NODES, chooseMove, luckOf, OPPONENT_NODES } = opponent;

  const isBigMistake = (candidates, move) =>
    Math.max(...candidates.map(winningChance)) - winningChance(move) >= BIG_MISTAKE;

  async function weigh(state, engine) {
    const over = chanceWhenOver(new Chess(state.fen), state.path);
    const chance = over ?? winningChance(await engine.evaluate(positionWithPath(state), CHANCE_NODES));
    return { ...state, chance, ...countDecided(state, chance) };
  }

  function playMove(state, uci, isYours) {
    const chess = new Chess(state.fen);
    chess.move(toMove(uci));
    return {
      ...state,
      path: [...state.path, { fen: state.fen, uci }],
      fen: chess.fen(),
      ply: state.ply + 1,
      moves: state.moves + (isYours ? 1 : 0),
    };
  }

  async function attemptGoal({ position, level, attempt }, engine) {
    const { game, ply, part, before, goal, key } = position;
    const { site, side } = game;
    let state = { fen: game.positions[ply], path: [], ply, moves: 0, chance: before, wonFor: 0, lostFor: 0 };
    let takenBack = 0;
    let end;
    while (!(end = endOf(state, side, goal))) {
      const isYours = (state.ply - ply) % 2 === 0;
      const candidates = await engine.rank(positionWithPath(state), OPPONENT_NODES, CANDIDATES);
      const rating = isYours ? level : opponentRating(site, level);
      const luckFor = (...what) => luckOf(key, attempt, state.ply, ...what);
      const luck = isYours ? luckFor("player", takenBack) : luckFor();
      const move = chooseMove(candidates, { part, site, rating, luck });
      if (isYours && takenBack < MOST_TAKEN_BACK && isBigMistake(candidates, move)) {
        takenBack++;
        if (luckFor("takes it back", takenBack) < TAKES_BACK) continue;
      }
      state = playMove(state, move.pv[0], isYours);
      if (!isYours) state = await weigh(state, engine);
    }
    return { isReached: isGoodEnd(end), end };
  }

  return async ({ position, level }, engine) => {
    const isOffered = await isReachable(position, engine);
    const attempts = [];
    for (let attempt = 0; isOffered && attempt < ATTEMPTS; attempt++) {
      attempts.push(await attemptGoal({ position, level, attempt }, engine));
    }
    return { goal: position.goal.name, isOffered, attempts };
  };
}

export function reportGoals(played) {
  console.log("\nGoals, from the positions that the page picks, for a player who plays like their rating:\n");
  const groups = [...Map.groupBy(played, ({ goal }) => goal), ["all", played]];
  console.table(Object.fromEntries(groups.map(([goal, positions]) => [goal, summarise(positions)])));
}

function summarise(positions) {
  const offered = positions.filter(({ isOffered }) => isOffered);
  const attempts = offered.flatMap((position) => position.attempts);
  const isReached = (attempt) => attempt.isReached;
  return {
    positions: positions.length,
    offered: offered.length,
    "reached per try": shareOf(attempts, isReached),
    [`within ${ATTEMPTS} tries`]: shareOf(offered, (position) => position.attempts.some(isReached)),
  };
}

const shareOf = (all, isCounted) =>
  all.length === 0 ? "-" : `${Math.round((100 * all.filter(isCounted).length) / all.length)}%`;
