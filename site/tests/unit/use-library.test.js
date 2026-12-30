import { renderHook } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { emptyLibrary, updateLibrary } from "@/library/store.js";

const game = (id) => ({ site: "chesscom", id, side: "white", moves: [{ uci: "e2e4" }], playedAt: Date.now() });
const BOTH = [
  ["chesscom", "somebody"],
  ["lichess", "somebody"],
];
const FAILED = { problem: "busy" };
const LATE = { handed: [game("a")] };

function readLibrary(lists, players = BOTH) {
  emptyLibrary(players);
  updateLibrary({ lists, isChecking: true, areStoriesReady: true });
  return renderHook(useLibrary).result.current;
}

test.each([
  ["nothing is known", {}],
  ["one site has no games", { chesscom: { games: [] } }],
  ["no site had games the last time", { chesscom: { games: [] }, lichess: { games: [] } }],
  ["one site has failed", { lichess: FAILED }],
  ["only the card's game is there", { chesscom: LATE }],
  ["only the card's game is there, and the other site has failed", { chesscom: LATE, lichess: FAILED }],
  ["only the card's game is there, and the other site has no games", { chesscom: LATE, lichess: { games: [] } }],
])("shows the outline while a site is asked and %s", (_, lists) => {
  expect(readLibrary(lists).isFirstTime).toBe(true);
});

test.each([
  ["one site has games", { lichess: { games: [game("b")] } }],
  ["every site has answered and the card's game is there", { chesscom: { ...LATE, games: [] }, lichess: FAILED }],
  ["every site had failed and the card's game is there", { chesscom: { ...LATE, ...FAILED }, lichess: FAILED }],
])("shows the list while a site is asked and %s", (_, lists) => {
  expect(readLibrary(lists).isFirstTime).toBe(false);
});

test.each([
  ["Chess.com has answered", { chesscom: { games: [] } }, BOTH, true],
  ["Chess.com hasn't answered yet", { chesscom: LATE, lichess: { games: [game("b")] } }, BOTH, false],
  ["Chess.com has failed", { chesscom: { games: [game("b")], ...FAILED } }, BOTH, false],
  ["only Lichess is asked", { lichess: { games: [game("b")] } }, [BOTH[1]], false],
])("knows whether games may be missing when %s", (_, lists, players, mayBeMissingGames) => {
  expect(readLibrary(lists, players)).toMatchObject({ mayBeMissingGames });
});
