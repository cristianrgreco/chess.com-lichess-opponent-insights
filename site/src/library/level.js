const WINNING = 80;
const LOSING = 20;
const BY_PLY = 40;
const RARE = 0.05;
const MOST_SHOWN = 2;

const reached = ({ chances }, test) => chances.slice(0, -1).some(test);
const wasWinning = (game, story) => reached(story, (chance) => chance >= WINNING);
const clockAt = (moves, mine) => moves.slice(0, BY_PLY).findLast((move) => move.mine === mine)?.clock;

const FACTS = {
  behind: {
    usual: 0.5,
    isAbout: ({ moves }) => moves.length >= BY_PLY && Number.isFinite(clockAt(moves, true)),
    isOne: ({ moves }) => clockAt(moves, true) < clockAt(moves, false),
  },
  onTime: {
    usual: 0.13,
    isAbout: () => true,
    isOne: ({ result, ending }) => result === "lost" && ending === "time",
  },
  letGo: {
    usual: 0.36,
    isAbout: wasWinning,
    isOne: ({ result }) => result !== "won",
  },
  kept: {
    isGood: true,
    usual: 0.64,
    isAbout: wasWinning,
    isOne: ({ result }) => result === "won",
  },
  saved: {
    isGood: true,
    usual: 0.26,
    isAbout: (game, story) => reached(story, (chance) => chance <= LOSING),
    isOne: ({ result }) => result !== "lost",
  },
};

export const isFact = (name) => Object.hasOwn(FACTS, name);

export function isOneOf(name, game, story) {
  const { isAbout, isOne } = FACTS[name];
  return Boolean(story) && isAbout(game, story) && isOne(game, story);
}

function chanceOfAtLeast(count, total, share) {
  let exactly = (1 - share) ** total;
  let fewer = 0;
  for (let i = 0; i < count; i++) {
    fewer += exactly;
    exactly *= ((total - i) / (i + 1)) * (share / (1 - share));
  }
  return 1 - fewer;
}

export function compareWithLevel(games, storyOf) {
  return Object.entries(FACTS)
    .map(([name, { usual, isAbout, isOne, isGood = false }]) => {
      const about = games.filter((game) => storyOf(game) && isAbout(game, storyOf(game)));
      const count = about.filter((game) => isOne(game, storyOf(game))).length;
      const total = about.length;
      return {
        name,
        isGood,
        count,
        total,
        usual: Math.round(total * usual),
        luck: chanceOfAtLeast(count, total, usual),
      };
    })
    .filter(({ count, luck }) => count > 0 && luck < RARE)
    .toSorted((a, b) => a.luck - b.luck)
    .slice(0, MOST_SHOWN);
}
