import { describeBatch, shareOf } from "@/library/batch.js";
import { keyOf } from "@/storage/saved.js";

const game = (id, playedAt) => ({ site: "chesscom", id, side: "white", moves: [{ uci: "e2e4" }], playedAt });
const [a, b, c, d] = ["a", "b", "c", "d"].map((id, i) => game(id, i));
const keys = (...games) => games.map(keyOf);
const batchOf = (games, { known = [], read = [] }) =>
  describeBatch(games, {
    stories: new Map(keys(...known, ...read).map((key) => [key, {}])),
    batch: { id: 1, read: new Set(keys(...read)) },
  });

test("counts only the games that weren't read before", () => {
  expect(batchOf([d, c, b, a], { known: [a, b], read: [c] })).toEqual({
    id: 1,
    toRead: keys(d),
    read: 1,
    total: 2,
    isNew: true,
  });
});

test("still counts a game that left the list when the other site's games arrived", () => {
  const { read, total } = batchOf([d, c], { read: [a] });

  expect({ read, total }).toEqual({ read: 1, total: 3 });
});

test.each([
  ["on a first visit", [d, c], {}],
  ["when some were left from last time", [d, c, b], { known: [c] }],
  ["when they're older ones", [d, c, b, a], { known: [d, c] }],
])("doesn't call games new %s", (_, games, state) => {
  expect(batchOf(games, state).isNew).toBe(false);
});

test("doesn't call games new when they're the first from their site", () => {
  const first = { ...game("l", 9), site: "lichess" };

  expect(batchOf([first, a], { known: [a] }).isNew).toBe(false);
});

test("follows how much of each game Stockfish has read", () => {
  const batch = batchOf([d, c, b, a], { known: [a], read: [b] });

  expect(shareOf(batch, new Map())).toBeCloseTo(1 / 3);
  expect(shareOf(batch, new Map([[keyOf(c), 0.5]]))).toBeCloseTo(1.5 / 3);
});
