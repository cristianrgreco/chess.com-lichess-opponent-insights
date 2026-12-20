import { decodeGame } from "@insights/handoff.js";
import { createHookCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";
import { FINISHED_GAMES, finishedGame, readChesscomEnd, toLichessExport } from "../../finished-games.js";

const toLichessRequest = (game) => ({ site: "lichess", side: game.side, export: toLichessExport(game) });
const toSeconds = (clock) => clock.split(":").reduce((total, part) => total * 60 + Number(part), 0);

function toChesscomRequest(game) {
  const { moves, clocks, ratings } = readChesscomEnd(game);
  return {
    site: "chesscom",
    id: "123",
    side: game.side,
    result: game.result,
    ending: game.ending,
    players: { you: { name: "Me", rating: ratings.you }, opponent: { name: "Them", rating: ratings.opponent } },
    moves: moves.map(({ san }) => san),
    spent: moves.map(({ time }) => time / 10),
    finalClocks: [toSeconds(clocks.white), toSeconds(clocks.black)],
  };
}

const createCard = (request) => {
  const game = readGame(request);
  return game && createHookCard(game);
};

const openLink = (address) => {
  const { pathname, hash } = new URL(address);
  const [, site, id] = pathname.split("/");
  return decodeGame({ site, id, hash });
};

test.each(FINISHED_GAMES.map((game) => [game.kind, game]))("finds %s on both sites", (kind, game) => {
  for (const request of [toLichessRequest(game), toChesscomRequest(game)]) {
    const { hook, side, position, address } = createCard(request);

    expect([request.site, hook.kind]).toEqual([request.site, kind]);
    expect(side).toEqual(game.side);
    expect(position.split(" ")).toHaveLength(6);
    expect(address).toMatch(/^http:\/\/localhost:5180\/.*&from=card$/);
    expect(openLink(address).moves.map(({ san }) => san)).toEqual(game.moves.split(" "));
  }
});

test("works without clocks", () => {
  const request = { ...toChesscomRequest(finishedGame("whereTurned")), spent: [] };

  const { hook } = createCard(request);

  expect(hook).toMatchObject({ kind: "whereTurned" });
  expect(hook.yourClock).toBeUndefined();
});

test("shows nothing when the moves don't replay, or the game is very short", () => {
  const request = toChesscomRequest(finishedGame("whereTurned"));

  expect(createCard({ ...request, moves: ["e4", "e5", "Ke3"] })).toBeNull();
  expect(createCard({ ...request, moves: request.moves.slice(0, 6), spent: [] })).toBeNull();
});
