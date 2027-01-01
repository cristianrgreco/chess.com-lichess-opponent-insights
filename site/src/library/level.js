import { speedOf } from "@insights/clocks.js";
import { hasClocks } from "@insights/game.js";

const BY_PLY = 40;
const RARE = 0.05;
const FEWEST = 10;
const USUALLY_LOST_ON_TIME = {
  chesscom: { bullet: 0.23, blitz: 0.1, rapid: 0.035 },
  lichess: { bullet: 0.29, blitz: 0.13, rapid: 0.035, classical: 0.03 },
};

const clockAt = (moves, mine) => moves.slice(0, BY_PLY).findLast((move) => move.mine === mine)?.clock;
const usuallyLostOnTime = ({ site, timeControl }) => USUALLY_LOST_ON_TIME[site][speedOf(site, timeControl)];
const hasFairClocks = (game) => hasClocks(game) && game.initial === game.timeControl?.initial;

const FACTS = {
  behind: {
    usual: () => 0.5,
    isAbout: ({ moves }) => moves.length >= BY_PLY,
    isOne: ({ moves }) => clockAt(moves, true) < clockAt(moves, false),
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
        usual: Math.round(shares.reduce((sum, share) => sum + share, 0)),
        luck: chanceOfAtLeast(count, shares),
      };
    })
    .filter((fact) => fact.name === chosen || isTelling(fact))
    .toSorted((a, b) => a.luck - b.luck);
}
