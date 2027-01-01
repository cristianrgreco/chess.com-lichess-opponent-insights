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

const clockAt = (moves, mine) => moves.slice(0, BY_PLY).findLast((move) => move.mine === mine)?.clock;
const aheadOnTheClock = ({ moves }) => clockAt(moves, true) - clockAt(moves, false);
const usuallyLostOnTime = ({ site, timeControl: { initial, increment } }) =>
  USUALLY_LOST_ON_TIME[site][`${initial}+${increment}`];
const hasFairClocks = (game) => hasClocks(game) && game.initial === game.timeControl?.initial;

const FACTS = {
  behind: {
    usual: () => 0.5,
    isAbout: (game) =>
      game.moves.length >= BY_PLY && Math.abs(aheadOnTheClock(game)) >= REAL_GAP * game.timeControl.initial,
    isOne: (game) => aheadOnTheClock(game) < 0,
  },
  onTime: {
    usual: usuallyLostOnTime,
    isAbout: (game) => usuallyLostOnTime(game) !== undefined,
    isOne: ({ result, ending }) => result === "lost" && ending === "time",
  },
};

const isAbout = (name, game) => hasFairClocks(game) && FACTS[name].isAbout(game);

export const isFact = (name) => Object.hasOwn(FACTS, name);
export const isOneOf = (name, game) => isAbout(name, game) && FACTS[name].isOne(game);

function chanceOfAtLeast(count, shares) {
  const chances = shares.reduce(
    (known, share) => [...known, 0].map((chance, i) => chance * (1 - share) + (known[i - 1] ?? 0) * share),
    [1],
  );
  return chances.slice(count).reduce((sum, chance) => sum + chance, 0);
}

const isTelling = ({ count, total, usual, luck }) => total >= FEWEST && count > usual && luck < RARE;

export function compareWithLevel(games, chosen = null) {
  return Object.keys(FACTS)
    .map((name) => {
      const about = games.filter((game) => isAbout(name, game));
      const shares = about.map(FACTS[name].usual);
      const count = about.filter((game) => isOneOf(name, game)).length;
      return {
        name,
        count,
        total: about.length,
        usual: Math.min(about.length, Math.max(1, Math.round(shares.reduce((sum, share) => sum + share, 0)))),
        luck: chanceOfAtLeast(count, shares),
      };
    })
    .filter((fact) => fact.name === chosen || isTelling(fact))
    .toSorted((a, b) => a.luck - b.luck);
}
