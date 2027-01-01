import { compareWithLevel, isOneOf } from "@/library/level.js";

const BLITZ = { initial: 180, increment: 0 };
const YOUR_LAST_MOVE = 38;

const gameOf = ({ yours = 60, theirs = 60, moves = 50, initial = 180, timeControl = BLITZ, ...game } = {}) => ({
  site: "lichess",
  result: "won",
  ending: "resignation",
  timeControl,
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
  expect(compareWithLevel(repeat(3), "onTime")).toMatchObject([{ name: "onTime", count: 0, total: 3 }]);
  expect(compareWithLevel([], "behind")).toMatchObject([{ name: "behind", count: 0, total: 0 }]);
});
