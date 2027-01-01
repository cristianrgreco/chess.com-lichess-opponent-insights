import { compareWithLevel, isOneOf } from "@/library/level.js";

const BLITZ = { initial: 180, increment: 0 };
const YOUR_LAST_MOVE = 38;

const gameOf = ({ yours = 60, theirs = 60, moves = 50, initial = 180, timeControl = BLITZ, ...game } = {}) => ({
  site: "lichess",
  result: "won",
  ending: "resignation",
  timeControl,
  players: { you: { rating: 1500 } },
  initial: timeControl && initial,
  moves: Array.from({ length: moves }, (_, ply) => ({
    mine: ply % 2 === 0,
    clock: ply > YOUR_LAST_MOVE + 1 ? 1 : ply % 2 === 0 ? yours : theirs,
  })),
  ...game,
});
const repeat = (count, game) => Array.from({ length: count }, () => gameOf(game));
const LOST_ON_TIME = { result: "lost", ending: "time" };

test("tells a player who is often behind on the clock at move 20", () => {
  const games = [...repeat(15, { yours: 30 }), ...repeat(5, { yours: 90 })];

  expect(compareWithLevel(games)).toMatchObject([{ name: "behind", count: 15, total: 20, usual: 10 }]);
});

test("says nothing that luck alone would often show", () => {
  const games = [...repeat(13, { yours: 30 }), ...repeat(7, { yours: 90 })];

  expect(compareWithLevel(games)).toEqual([]);
  expect(compareWithLevel(repeat(9, { yours: 30 }))).toEqual([]);
});

test("compares losses on time with what's usual in the time controls that were played", () => {
  const inBlitz = [...repeat(7, LOST_ON_TIME), ...repeat(13)];
  const bullet = { timeControl: { initial: 60, increment: 0 }, initial: 60 };
  const inBullet = [...repeat(7, { ...LOST_ON_TIME, ...bullet }), ...repeat(13, bullet)];

  expect(compareWithLevel(inBlitz)).toMatchObject([{ name: "onTime", count: 7, total: 20, usual: 3 }]);
  expect(compareWithLevel(inBullet)).toEqual([]);
});

test("never says that something usually happens in none of the games", () => {
  const rapid = { timeControl: { initial: 600, increment: 0 }, initial: 600 };
  const games = [...repeat(4, { ...LOST_ON_TIME, ...rapid }), ...repeat(8, rapid)];

  expect(compareWithLevel(games)).toMatchObject([{ name: "onTime", count: 4, total: 12, usual: 1 }]);
});

test("says nothing about time controls that nobody has measured", () => {
  const rare = { timeControl: { initial: 240, increment: 7 }, initial: 240 };

  expect(compareWithLevel(repeat(20, { ...LOST_ON_TIME, ...rare }))).toEqual([]);
});

test.each([
  ["without clocks", { timeControl: null }],
  ["in which the player went berserk", { initial: 90 }],
])("leaves out games %s", (_, game) => {
  expect(compareWithLevel(repeat(20, { ...LOST_ON_TIME, yours: 30, ...game }))).toEqual([]);
  expect(isOneOf("behind", gameOf({ yours: 30, ...game }))).toBe(false);
});

test("leaves out games that ended before move 20, and clocks that were nearly equal", () => {
  expect(isOneOf("behind", gameOf({ yours: 30, moves: 39 }))).toBe(false);
  expect(isOneOf("behind", gameOf({ yours: 30, moves: 40 }))).toBe(true);
  expect(isOneOf("behind", gameOf({ yours: 52 }))).toBe(false);
  expect(isOneOf("behind", gameOf({ yours: 51 }))).toBe(true);
  expect(compareWithLevel(repeat(20, { yours: 52 }))).toEqual([]);
});

test("keeps the one that's chosen, even when it's no longer out of the ordinary", () => {
  expect(compareWithLevel(repeat(3), { chosen: "onTime" })).toMatchObject([{ name: "onTime", count: 0, total: 3 }]);
  for (const chosen of ["behind", "letGo"]) {
    expect(compareWithLevel([], { chosen })).toMatchObject([{ name: chosen, count: 0, total: 0 }]);
  }
});

describe("what needs the analysis", () => {
  const storyOf = ({ chances }) => chances && { chances };
  const compare = (games, options) => compareWithLevel(games, { storyOf, read: games, ...options });
  const flat = (changes) => Array.from({ length: 51 }, (_, ply) => changes[ply] ?? 50);
  const isOne = (name, game) => isOneOf(name, gameOf(game), { chances: game.chances });
  const MISTAKE_PLY = 30;
  const withMistake = ({ spent = 2, clock = 60, cost = 40, ...game } = {}) => {
    const played = gameOf(game);
    return {
      ...played,
      moves: played.moves.map((move, ply) => ({
        ...move,
        ply,
        clock: ply === MISTAKE_PLY ? clock : move.clock,
        spent: ply === MISTAKE_PLY ? spent : 10,
      })),
      chances: Array.from({ length: 51 }, (_, i) => (i > MISTAKE_PLY ? 50 - cost : 50)),
    };
  };

  test("tells a player who often comes out of the opening worse", () => {
    const games = [...repeat(15, { chances: flat({ 20: 30 }) }), ...repeat(5, { chances: flat({ 20: 70 }) })];

    expect(compare(games)).toMatchObject([{ name: "opening", count: 15, total: 20, usual: 10 }]);
  });

  test("leaves out games that were about equal after 10 moves, or over by then", () => {
    expect(isOne("opening", { chances: flat({ 20: 41 }) })).toBe(false);
    expect(isOne("opening", { chances: flat({ 20: 40 }) })).toBe(true);
    expect(compare(repeat(20, { chances: flat({ 20: 41 }) }))).toEqual([]);
    expect(compare(repeat(20, { chances: flat({ 19: 10 }).slice(0, 20) }))).toEqual([]);
  });

  test("counts the winning games that weren't won, drawn ones too", () => {
    const winning = { chances: flat({ 30: 85 }) };
    const games = [
      ...repeat(10, { ...winning, result: "lost" }),
      ...repeat(5, { ...winning, result: "drew" }),
      ...repeat(5, winning),
      ...repeat(10, { chances: flat({ 30: 84 }), result: "lost" }),
    ];

    expect(compare(games)).toMatchObject([{ name: "letGo", count: 15, total: 20 }]);
  });

  test("expects fewer wins to be let go from a stronger player", () => {
    const usualAt = (rating) =>
      compare(repeat(20, { chances: flat({ 30: 90 }), result: "lost", players: { you: { rating } } }))[0].usual;

    expect(usualAt(800)).toBeGreaterThan(usualAt(2000));
  });

  test("looks at the worst mistake of each game, and how long the player took for it", () => {
    const games = [
      ...Array.from({ length: 15 }, () => withMistake({ spent: 3 })),
      ...Array.from({ length: 5 }, () => withMistake({ spent: 3.1 })),
      ...Array.from({ length: 5 }, () => withMistake({ cost: 14 })),
    ];

    expect(compare(games)).toMatchObject([{ name: "rushed", count: 15, total: 20 }]);
  });

  test("leaves out the first six moves, which many players know by heart", () => {
    const dropAt = (ply) => ({
      ...withMistake(),
      chances: Array.from({ length: 51 }, (_, i) => (i > ply ? 20 : 50)),
      moves: withMistake().moves.map((move) => ({ ...move, spent: 2, clock: 60 })),
    });
    const isRushed = (game) => isOneOf("rushed", game, { chances: game.chances });

    expect(isRushed(dropAt(10))).toBe(false);
    expect(isRushed(dropAt(12))).toBe(true);
  });

  test.each([
    ["rushed", 47, 35, withMistake],
    ["letGo", 27, 32, (game) => gameOf({ ...game, chances: flat({ 30: 90 }) })],
  ])("has averages of each site's own for %s: %i and %i in 100", (name, onChesscom, onLichess, play) => {
    const usualOn = (site) => {
      const games = Array.from({ length: 100 }, () => play({ site }));
      return compare(games, { chosen: name }).find((fact) => fact.name === name).usual;
    };

    expect([usualOn("chesscom"), usualOn("lichess")]).toEqual([onChesscom, onLichess]);
  });

  test("expects more mistakes in a rush in faster games", () => {
    const usualIn = (initial) => {
      const timeControl = { initial, increment: 0 };
      const games = Array.from({ length: 20 }, () => withMistake({ timeControl, initial, clock: initial / 2 }));
      return compare(games).find(({ name }) => name === "rushed").usual;
    };

    expect(usualIn(180)).toBeGreaterThan(usualIn(600));
  });

  test.each([
    ["with little time left", { clock: 10 }],
    ["in bullet", { timeControl: { initial: 120, increment: 1 }, initial: 120 }],
    ["in which the player went berserk", { initial: 90 }],
    ["without clocks", { timeControl: null }],
  ])("doesn't call a mistake rushed %s", (_, changes) => {
    expect(compare(Array.from({ length: 20 }, () => withMistake(changes)))).toEqual([]);
  });

  test("compares nobody without a rating with players of their rating", () => {
    const players = { you: { rating: null } };
    const letGo = repeat(20, { chances: flat({ 30: 90 }), result: "lost", players });

    expect(compare([...letGo, ...Array.from({ length: 20 }, () => withMistake({ players }))])).toEqual([]);
  });

  test("counts only the games that were all read, and says that it's still counting before that", () => {
    const games = repeat(20, { chances: flat({ 20: 30 }), yours: 30 });
    const namesOf = (facts) => facts.map(({ name }) => name);

    expect(namesOf(compare(games, { read: null }))).toEqual(["behind"]);
    expect(compare(games, { read: null, chosen: "opening" })).toContainEqual(
      expect.objectContaining({ name: "opening", isCounting: true }),
    );
    expect(compare([...games, ...games], { read: games })).toMatchObject([
      { name: "behind", total: 40 },
      { name: "opening", total: 20 },
    ]);
  });
});
