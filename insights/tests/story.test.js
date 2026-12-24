import { createGame } from "../src/game.js";
import { findMoments, tellStory } from "../src/story.js";
import { checkHeadline } from "./support/truth.js";

const MOVES = ["Nf3", "Nf6", "Ng1", "Ng8"];
const START = 50;

function tell(swings, details = {}) {
  const plies = 40;
  const game = createGame({
    site: "chesscom",
    id: "test",
    side: "white",
    result: "lost",
    ending: "time",
    moves: Array.from({ length: plies }, (_, ply) => MOVES[ply % 4]),
    ...details,
  });
  let chance = START;
  const chances = [START, ...game.moves.map(({ ply }) => (chance = swings[ply] ?? chance))];
  const story = tellStory(game, chances);
  return { story, moments: findMoments(game, chances, story, "middle"), lies: checkHeadline(game, { story, chances }) };
}

test("says a move decided the game when the player never got back to level", () => {
  const { story } = tell({ 9: 88, 14: 25, 30: 8 });

  expect(story).toMatchObject({ kind: "thrownAway", turn: 14, isFinal: true });
});

test("doesn't say a move decided the game when the player got back to level", () => {
  const { story } = tell({ 9: 88, 14: 33, 21: 50, 34: 10 });

  expect(story).toMatchObject({ kind: "thrownAway", turn: 14, isFinal: false });
});

test("never says a lost chance decided a game that was drawn", () => {
  const { story } = tell({ 9: 88, 14: 50 }, { result: "drew", ending: "agreement" });

  expect(story).toMatchObject({ turn: 14, isFinal: false });
});

test("includes the move that brought the player back, even when others swung more", () => {
  const swings = { 5: 86, 6: 6, 7: 27, 9: 42, 11: 50, 13: 90, 14: 33, 17: 50, 20: 22, 23: 48, 26: 10, 29: 45, 32: 9 };

  expect(tell(swings).moments).toContain(7);
});

test("leaves small moves out when nothing needs explaining", () => {
  const { moments } = tell({ 5: 62, 6: 50, 7: 62, 8: 50, 9: 62, 10: 50, 11: 62, 12: 50 });

  expect(moments).toHaveLength(5);
});

test.each([
  ["won", "level", {}, "wonLevel"],
  ["won", "behind", { 10: 40, 12: 32, 14: 25, 16: 18 }, "wonBehind"],
  ["won", "level after their mistake", { 11: 75, 20: 50 }, "wonLevel"],
  ["lost", "level", {}, "lostLevel"],
  ["lost", "ahead", { 11: 75, 13: 92 }, "lostAhead"],
])("doesn't guess why a game was %s when it ended %s", (result, _, swings, headline) => {
  for (const ending of ["other", "unknown"]) {
    const { story, lies } = tell(swings, { result, ending });

    expect(story.headline).toEqual({ kind: headline });
    expect(lies).toEqual([]);
  }
});

test("still names the move that lost a game with an unknown ending", () => {
  const { story, lies } = tell({ 9: 88, 14: 25, 30: 8 }, { ending: "unknown" });

  expect(story).toMatchObject({ kind: "thrownAway", turn: 14 });
  expect(lies).toEqual([]);
});
