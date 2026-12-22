import { groupByTime, recordOf } from "@/library/time-groups.js";

const NOW = new Date(2026, 11, 23, 15);
const at = (...parts) => ({ playedAt: new Date(...parts).getTime() });

test.each([
  ["today", [2026, 11, 23, 0, 5]],
  ["yesterday", [2026, 11, 22, 23, 55]],
  ["thisWeek", [2026, 11, 21, 9]],
  ["lastWeek", [2026, 11, 20, 23]],
  ["lastWeek", [2026, 11, 14, 0]],
  ["thisMonth", [2026, 11, 13, 23]],
  ["2026-11", [2026, 10, 30, 23]],
  ["2025-12", [2025, 11, 31, 23]],
])("puts a game in %s", (name, parts) => {
  expect(groupByTime([at(...parts)], NOW)).toMatchObject([{ name }]);
});

test("never calls yesterday's games this week's, and keeps the order", () => {
  const games = [at(2026, 11, 23, 9), at(2026, 11, 22, 9), at(2026, 11, 21, 9), at(2026, 11, 21, 8)];

  expect(groupByTime(games, NOW).map(({ name, games: group }) => [name, group.length])).toEqual([
    ["today", 1],
    ["yesterday", 1],
    ["thisWeek", 2],
  ]);
});

test("counts a group's results", () => {
  const games = ["won", "lost", "lost"].map((result) => ({ result }));

  expect(recordOf(games)).toEqual({ won: 1, lost: 2, drew: 0 });
});
