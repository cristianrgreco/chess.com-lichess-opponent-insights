import { toUsername } from "@/library/username.js";

test.each([
  ["somebody", "somebody"],
  [" Some-Body_1 ", "Some-Body_1"],
  ["@somebody", "somebody"],
  ["https://www.chess.com/member/somebody", "somebody"],
  ["https://www.chess.com/ru/member/somebody/games?page=2", "somebody"],
  ["lichess.org/@/Somebody/all", "Somebody"],
])("reads a username from %s", (typed, expected) => {
  expect(toUsername(typed)).toEqual(expected);
});
