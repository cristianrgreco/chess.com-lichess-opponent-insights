import { RESULTS, practisedKeyOf } from "@/library/practice.js";
import { findSinceReplayed } from "@/library/since-replayed.js";

const DAY = 86_400_000;
const NOON = Date.UTC(2026, 11, 20, 12);
const PLY = 20;

const storyOfReason = (kind) => ({
  story: { kind: "lostInOneMove" },
  moments: [{ ply: PLY, mine: true, isTurn: true, reason: { kind } }],
});
const lost = (id, daysAgo) => ({
  site: "lichess",
  id,
  side: "white",
  result: "lost",
  playedAt: NOON - daysAgo * DAY,
  players: { you: { name: "Player" }, opponent: { name: "Opponent" } },
});
const PLAYERS = [["lichess", "player"]];
const GAME = lost("now", 0);
const EARLIER = lost("earlier", 4);
const WON = { ...GAME, result: "won" };
const dayOfTest = (daysAgo) => Math.floor((NOON - daysAgo * DAY) / DAY);

function find(kind, { game = GAME, analysis = storyOfReason(kind), earlier = EARLIER, earlierKind = kind, entry }) {
  const stories = { [earlier.id]: storyOfReason(earlierKind), [game.id]: analysis };
  return findSinceReplayed(game, analysis, {
    games: [game, earlier],
    players: PLAYERS,
    storyOf: ({ id }) => stories[id],
    practised: entry ? { [practisedKeyOf(earlier, PLY)]: { result: RESULTS.later, ...entry } } : {},
  });
}
const REPLAYED = { day: dayOfTest(2), at: NOON - 2 * DAY };

test("says that a mistake was replayed before, with the game that it's from", () => {
  expect(find("ignoredThreat", { entry: REPLAYED })).toMatchObject({ game: EARLIER, pattern: "threat" });
});

test.each([
  ["it was never replayed", {}],
  ["it was skipped, or the answer was shown", { entry: { ...REPLAYED, result: RESULTS.shown } }],
  ["it was replayed after this game", { entry: { day: dayOfTest(0), at: NOON + 1 } }],
  ["only the day is known, and it's the same one", { entry: { day: dayOfTest(0) } }],
  ["it was another mistake", { entry: REPLAYED, earlierKind: "pieceLeft" }],
  ["the game was won", { entry: REPLAYED, game: WON }],
  ["it's somebody else's game", { entry: REPLAYED, game: { ...GAME, players: { you: { name: "Friend" } } } }],
  [
    "it's the player's game, seen by the opponent",
    { entry: REPLAYED, game: { ...GAME, players: { you: { name: "Opponent" } } } },
  ],
  ["it's their name on the other site", { entry: REPLAYED, game: { ...GAME, site: "chesscom" } }],
  ["the player has no name", { entry: REPLAYED, game: { ...GAME, players: { you: { name: null } } } }],
  ["the other game is the later one", { entry: REPLAYED, earlier: lost("earlier", -1) }],
])("says nothing when %s", (_, options) => {
  expect(find("ignoredThreat", options)).toBeNull();
});

test("only calls a tactic or a missed chance the same when it's of the same kind", () => {
  expect(find("fork", { entry: REPLAYED, earlierKind: "fork" })).toMatchObject({ game: EARLIER });
  expect(find("fork", { entry: REPLAYED, earlierKind: "promotion" })).toBeNull();
});

test("trusts the day that older versions kept, if it's an earlier one", () => {
  expect(find("ignoredThreat", { entry: { day: dayOfTest(2) } })).toMatchObject({ game: EARLIER });
});
