const WINNING = 80;
const LOSING = 20;
const USUAL = { letGo: 0.36, onTime: 0.11, saved: 0.21 };

const reached = ({ chances }, test) => chances.slice(0, -1).some(test);

const FACTS = {
  letGo: {
    isAbout: (game, story) => reached(story, (chance) => chance >= WINNING),
    isOne: ({ result }) => result !== "won",
  },
  onTime: {
    isAbout: () => true,
    isOne: ({ result, ending }) => result === "lost" && ending === "time",
  },
  saved: {
    isGood: true,
    isAbout: (game, story) => reached(story, (chance) => chance <= LOSING),
    isOne: ({ result }) => result !== "lost",
  },
};

export const isFact = (name) => Object.hasOwn(FACTS, name);

export function isOneOf(name, game, story) {
  const { isAbout, isOne } = FACTS[name];
  return Boolean(story) && isAbout(game, story) && isOne(game, story);
}

export function compareWithLevel(games, storyOf) {
  return Object.entries(FACTS).flatMap(([name, { isAbout, isOne, isGood = false }]) => {
    const about = games.filter((game) => storyOf(game) && isAbout(game, storyOf(game)));
    const count = about.filter((game) => isOne(game, storyOf(game))).length;
    const usual = Math.round(about.length * USUAL[name]);
    return count > 0 && count !== usual ? [{ name, isGood, count, total: about.length, usual }] : [];
  });
}
