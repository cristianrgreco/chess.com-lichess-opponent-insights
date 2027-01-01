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

test.each([
  ["levelUntil", "between 40% and 60%", { 5: 59, 9: 41, 13: 52, 20: 8 }],
  ["decidedOn", "once above 60%", { 5: 61, 9: 52, 20: 8 }],
  ["decidedOn", "once below 40%", { 5: 39, 9: 52, 20: 8 }],
])("the headline is %s when the chances before were %s", (kind, _, swings) => {
  const { story, lies } = tell(swings, { ending: "resignation" });

  expect(story.headline).toEqual({ kind, number: 11 });
  expect(lies).toEqual([]);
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

test("turns a comeback on the move that got the player out for good, not on an earlier swing", () => {
  const { story, lies } = tell({ 8: 37, 9: 88, 14: 45, 20: 2, 21: 47, 25: 80 }, { result: "won", ending: "checkmate" });

  expect(story).toMatchObject({ kind: "comeback", turn: 21, headline: { kind: "comeback", low: 2 } });
  expect(lies).toEqual([]);
});

test("turns a saved draw on the move that got the player out for good", () => {
  const { story, lies } = tell({ 8: 24, 9: 75, 14: 45, 20: 5, 25: 50 }, { result: "drew", ending: "agreement" });

  expect(story).toMatchObject({ kind: "savedDraw", turn: 25 });
  expect(lies).toEqual([]);
});

const BIT_BY_BIT = { 20: 5, 23: 15, 25: 27, 27: 38, 29: 49, 31: 60, 33: 72 };

test.each([
  ["comeback", BIT_BY_BIT, { result: "won", ending: "checkmate" }],
  ["savedDraw", { ...BIT_BY_BIT, 31: 50, 33: 50 }, { result: "drew", ending: "agreement" }],
])("names no turning point when a %s came bit by bit after an earlier swing", (kind, swings, details) => {
  const { story, lies } = tell({ 9: 75, 14: 45, ...swings }, details);

  expect(story).toMatchObject({ kind, turn: null, headline: { kind, low: 5 } });
  expect(lies).toEqual([]);
});

test.each([
  ["better", {}, "drawYouWereBetter"],
  ["better, then worse", { 34: 40, 36: 28, 37: 38, 39: 50 }, "drawEitherWay"],
])("doesn't call a draw even when the player was %s and lost it bit by bit", (_, later, headline) => {
  const lead = { 5: 60, 9: 70, 13: 80, 17: 88, 20: 78, 24: 68, 28: 58, 32: 50 };
  const { story, lies } = tell({ ...lead, ...later }, { result: "drew", ending: "agreement" });

  expect(story).toMatchObject({ turn: null, headline: { kind: headline } });
  expect(lies).toEqual([]);
});

test("doesn't call a draw a win until the move that lost a level position", () => {
  const slowlyBack = { 5: 65, 7: 81, 9: 70, 11: 60, 13: 50, 15: 47 };
  const { story } = tell({ ...slowlyBack, 16: 31, 20: 45 }, { result: "drew", ending: "agreement" });

  expect(story).toMatchObject({ turn: 16, headline: { kind: "drawYouWereBetter" } });
});

test("doesn't say that a win got away when the player was still winning at the end", () => {
  const { story, lies } = tell({ 9: 99, 20: 84 }, { result: "drew", ending: "time" });

  expect(story).toMatchObject({ kind: "winNotTaken", turn: null, headline: { kind: "winningDraw" } });
  expect(lies).toEqual([]);
});

test.each([
  ["with time to think", 90, "resignedEven", "resignedEven"],
  ["with a second left", 1, "resignedNoTime", "outOfTimeLevel"],
])("tells a player who resigned a level game %s from others", (_, left, kind, headline) => {
  const clocks = Array.from({ length: 40 }, (_, ply) => (ply % 2 === 0 ? left : 60));
  const { story, lies } = tell({}, { ending: "resignation", timeControl: { initial: 180, increment: 0 }, clocks });

  expect(story).toMatchObject({ kind, headline: { kind: headline } });
  expect(lies).toEqual([]);
});

test("doesn't call it level when the move left the player better", () => {
  const { story, lies } = tell({ 5: 90, 20: 66, 26: 10 }, { ending: "resignation" });

  expect(story.headline.kind).not.toBe("aheadThenLevel");
  expect(lies).toEqual([]);
});
