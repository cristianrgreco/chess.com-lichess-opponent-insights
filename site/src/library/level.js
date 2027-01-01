import { hasClocks } from "@insights/game.js";

const BY_PLY = 40;
const RARE = 0.05;
const FEWEST = 10;
const REAL_GAP = 0.05;
const USUALLY_LOST_ON_TIME = {
  chesscom: {
    "60+0": 0.285,
    "60+1": 0.21,
    "120+1": 0.145,
    "180+0": 0.105,
    "180+2": 0.06,
    "300+0": 0.07,
    "600+0": 0.025,
    "900+10": 0.01,
  },
  lichess: {
    "30+0": 0.25,
    "60+0": 0.24,
    "180+0": 0.15,
    "180+2": 0.1,
    "300+0": 0.105,
    "300+3": 0.08,
    "360+3": 0.045,
    "420+3": 0.03,
    "600+0": 0.035,
    "600+5": 0.025,
    "900+10": 0.03,
  },
};

const LET_GO = {
  chesscom: [-0.99, -0.21, -0.04],
  lichess: [-0.85, -0.2, -0.22],
};
const RUSHED = {
  chesscom: [-0.65, 0.06, -1.04],
  lichess: [-1, 0.15, -0.76],
};
const AFTER_THE_OPENING = 20;
const WORSE = 40;
const WINNING = 85;
const MISTAKE = 15;
const BOOK_PLIES = 12;
const IN_A_RUSH = 3;
const TIME_LEFT = 0.1;
const SHORTEST_TO_THINK = 180;
const MOVES_IN_A_GAME = 40;

const clockAt = (moves, mine) => moves.slice(0, BY_PLY).findLast((move) => move.mine === mine)?.clock;
const aheadOnTheClock = ({ moves }) => clockAt(moves, true) - clockAt(moves, false);
const usuallyLostOnTime = ({ site, timeControl: { initial, increment } }) =>
  USUALLY_LOST_ON_TIME[site][`${initial}+${increment}`];
const hasFairClocks = (game) => hasClocks(game) && game.initial === game.timeControl?.initial;
const hasMeasuredRating = ({ timeControl, players }) => Boolean(timeControl) && Number.isFinite(players?.you.rating);

function shareOfPlayers([base, byRating, byTime], { players, timeControl: { initial, increment } }) {
  const time = Math.log((initial + MOVES_IN_A_GAME * increment) / 300);
  return 1 / (1 + Math.exp(-(base + (byRating * (players.you.rating - 1500)) / 400 + byTime * time)));
}

function worstMistake({ moves }, { chances }) {
  const costOf = ({ ply }) => chances[ply] - chances[ply + 1];
  const mistakes = moves.filter((move) => move.mine && move.ply >= BOOK_PLIES && costOf(move) >= MISTAKE);
  return mistakes.toSorted((a, b) => costOf(b) - costOf(a))[0] ?? null;
}

function hadTime({ initial }, { clock, spent }) {
  return clock + spent >= TIME_LEFT * initial;
}

const FACTS = {
  behind: {
    usual: () => 0.5,
    isAbout: (game) =>
      hasFairClocks(game) &&
      game.moves.length >= BY_PLY &&
      Math.abs(aheadOnTheClock(game)) >= REAL_GAP * game.timeControl.initial,
    isOne: (game) => aheadOnTheClock(game) < 0,
  },
  onTime: {
    usual: usuallyLostOnTime,
    isAbout: (game) => hasFairClocks(game) && usuallyLostOnTime(game) !== undefined,
    isOne: ({ result, ending }) => result === "lost" && ending === "time",
  },
  opening: {
    needsAnalysis: true,
    usual: () => 0.5,
    isAbout: (game, { chances }) => Math.abs(chances[AFTER_THE_OPENING] - 50) >= 50 - WORSE,
    isOne: (game, { chances }) => chances[AFTER_THE_OPENING] <= WORSE,
  },
  letGo: {
    needsAnalysis: true,
    usual: (game) => shareOfPlayers(LET_GO[game.site], game),
    isAbout: (game, { chances }) => hasMeasuredRating(game) && Math.max(...chances.slice(1)) >= WINNING,
    isOne: ({ result }) => result !== "won",
  },
  rushed: {
    needsAnalysis: true,
    usual: (game) => shareOfPlayers(RUSHED[game.site], game),
    isAbout(game, analysis) {
      if (!hasFairClocks(game) || !hasMeasuredRating(game) || game.initial < SHORTEST_TO_THINK) return false;
      const worst = worstMistake(game, analysis);
      return worst !== null && hadTime(game, worst);
    },
    isOne: (game, analysis) => worstMistake(game, analysis).spent <= IN_A_RUSH,
  },
};

export const FACT_NAMES = Object.keys(FACTS);
const isAbout = (name, game, analysis) =>
  (!FACTS[name].needsAnalysis || Boolean(analysis)) && FACTS[name].isAbout(game, analysis);

export const isFact = (name) => Object.hasOwn(FACTS, name);
export const isOneOf = (name, game, analysis) => isAbout(name, game, analysis) && FACTS[name].isOne(game, analysis);

function chanceOfAtLeast(count, shares) {
  const chances = shares.reduce(
    (known, share) => [...known, 0].map((chance, i) => chance * (1 - share) + (known[i - 1] ?? 0) * share),
    [1],
  );
  return chances.slice(count).reduce((sum, chance) => sum + chance, 0);
}

function compare(name, games, storyOf) {
  const about = games.filter((game) => isAbout(name, game, storyOf(game)));
  const shares = about.map(FACTS[name].usual);
  const count = about.filter((game) => isOneOf(name, game, storyOf(game))).length;
  return {
    name,
    count,
    total: about.length,
    usual: Math.min(about.length, Math.max(1, Math.round(shares.reduce((sum, share) => sum + share, 0)))),
    luck: chanceOfAtLeast(count, shares),
  };
}

const isTelling = ({ count, total, usual, luck }) => total >= FEWEST && count > usual && luck < RARE;

export function compareWithLevel(games, { storyOf = () => null, read = null, chosen = null } = {}) {
  return FACT_NAMES.map((name) => {
    const counted = FACTS[name].needsAnalysis && games.length > 0 ? read : games;
    return counted ? compare(name, counted, storyOf) : { name, isCounting: true, luck: 1 };
  })
    .filter((fact) => fact.name === chosen || isTelling(fact))
    .toSorted((a, b) => a.luck - b.luck);
}
