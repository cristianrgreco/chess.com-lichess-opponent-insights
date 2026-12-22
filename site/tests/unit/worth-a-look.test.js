import { findWorthALook } from "@/library/worth-a-look.js";

const turnAt = (before, after) => ({
  story: { turn: 20 },
  moments: [{ ply: 20, isTurn: true, mine: true, before, after, reason: { kind: "pieceLeft" } }],
});
const lost = (id) => ({ id, result: "lost" });
const games = [lost("a"), lost("b"), lost("c"), lost("d"), lost("e"), { id: "won", result: "won" }];
const stories = {
  a: turnAt(50, 40),
  b: turnAt(90, 10),
  c: turnAt(80, 30),
  d: turnAt(70, 40),
  e: { story: { turn: null }, moments: [] },
  won: turnAt(10, 90),
};
const storyOf = ({ id }) => stories[id];
const idsOf = (found) => found.map(({ id }) => id).join("");

test("shows the lost games that cost the most first", () => {
  expect(idsOf(findWorthALook(games, storyOf, new Set()))).toEqual("bcd");
});

test("puts the games that the player has viewed last", () => {
  expect(idsOf(findWorthALook(games, storyOf, new Set([games[1]])))).toEqual("cda");
});

test("shows none until there are enough", () => {
  expect(findWorthALook(games.slice(2), storyOf, new Set())).toEqual([]);
});
