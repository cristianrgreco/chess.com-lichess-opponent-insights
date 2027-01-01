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
  chesscom: [-1, -0.215, -0.036],
  lichess: [-0.684, -0.199, -0.216],
};
const RUSHED = {
  chesscom: [-0.556, 0.089, -1.064],
  lichess: [-1.004, 0.153, -0.759],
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

const isTelling = ({ count, total, usual, luck }) => total >= FEWEST && count > usual && luck < RARE;

export function compareWithLevel(games, { storyOf = () => null, isRead = false, isLate = false, chosen = null } = {}) {
  return Object.keys(FACTS)
    .filter((name) => isRead || name === chosen || !FACTS[name].needsAnalysis)
    .map((name) => {
      const about = games.filter((game) => isAbout(name, game, storyOf(game)));
      const shares = about.map(FACTS[name].usual);
      const count = about.filter((game) => isOneOf(name, game, storyOf(game))).length;
      return {
        name,
        isLate: isLate && Boolean(FACTS[name].needsAnalysis),
        count,
        total: about.length,
        usual: Math.min(about.length, Math.max(1, Math.round(shares.reduce((sum, share) => sum + share, 0)))),
        luck: chanceOfAtLeast(count, shares),
      };
    })
    .filter((fact) => fact.name === chosen || isTelling(fact))
    .toSorted((a, b) => a.isLate - b.isLate || a.luck - b.luck);
}
