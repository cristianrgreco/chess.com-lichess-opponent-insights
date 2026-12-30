import { decodeGame } from "@insights/handoff.js";
import { findHook } from "@insights/hook.js";
import { createFactCard, createHookCard, createSettledCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";
import { FINISHED_GAMES, finishedGame, toLichessExport } from "../../finished-games.js";

const toLichessRequest = (game) => ({ site: "lichess", side: game.side, export: toLichessExport(game) });
function toChesscomRequest({ side, result, ending, moves, clocks, timeControl, ratings }) {
  return {
    site: "chesscom",
    id: "123",
    side,
    result,
    ending,
    players: { you: { name: "Me", rating: ratings.you }, opponent: { name: "Them", rating: ratings.opponent } },
    moves: moves.split(" "),
    clocks,
    timeControl,
  };
}

const NEED_THE_ENGINE = ["missedPiece", "theyMissedPiece"];
const createCard = (request) => {
  const game = readGame(request);
  return game && createFactCard(game);
};
const createCheckedCard = (request) => {
  const game = readGame(request);
  return createHookCard(game, findHook(game));
};

const openLink = (address) => {
  const { pathname, hash } = new URL(address);
  const [, site, id] = pathname.split("/");
  return decodeGame({ site, id, hash });
};

test.each(FINISHED_GAMES.map((game) => [game.kind, game]))("finds %s on both sites", (kind, game) => {
  for (const request of [toLichessRequest(game), toChesscomRequest(game)]) {
    const { hook, side, position, address } = createCheckedCard(request);

    expect([request.site, hook.kind]).toEqual([request.site, kind]);
    expect(side).toEqual(game.side);
    expect(position.split(" ")).toHaveLength(6);
    expect(address).toMatch(/^https:\/\/chessgameinsights\.com\/.*&card=stockfish&from=card$/);
    expect(openLink(address).moves.map(({ san }) => san)).toEqual(game.moves.split(" "));
  }
});

test.each(FINISHED_GAMES.map((game) => [game.kind, game]))(
  "states only facts about %s without the engine",
  (kind, game) => {
    for (const request of [toLichessRequest(game), toChesscomRequest(game)]) {
      const { hook, address } = createCard(request);

      if (NEED_THE_ENGINE.includes(kind)) expect(NEED_THE_ENGINE).not.toContain(hook.kind);
      else expect(hook.kind).toEqual(kind);
      const isAboutAMove = ["missedMate", "theyMissedMate", "hugeThink", "longThink"].includes(hook.kind);
      expect(/&from=card&move=\d+$/.test(address)).toBe(isAboutAMove);
      expect(address.includes("from=card")).toBe(isAboutAMove);
      expect(address).toContain("&card=rules");
    }
  },
);

test("tells the website when a Chess.com game ended", () => {
  const playedAt = Date.UTC(2026, 11, 28, 18, 30);
  const { address } = createCheckedCard({ ...toChesscomRequest(finishedGame("missedMate")), playedAt });

  expect(openLink(address)).toMatchObject({ playedAt });
});

describe("without waiting for Stockfish", () => {
  const MISSED_BY_THE_OPPONENT = 26;
  const settledKind = (request) => createSettledCard(readGame(request))?.hook.kind ?? null;
  const theirChance = toChesscomRequest(finishedGame("theyMissedMate"));
  const afterTheirChance = {
    ...theirChance,
    moves: theirChance.moves.slice(0, 2 * MISSED_BY_THE_OPPONENT),
    clocks: theirChance.clocks.slice(0, 2 * MISSED_BY_THE_OPPONENT),
    ending: "resignation",
  };

  test.each(FINISHED_GAMES.map((game) => [game.kind, game]))(
    "decides nothing about %s but your missed mate",
    (kind, game) => {
      expect(settledKind(toLichessRequest(game))).toEqual(kind === "missedMate" ? kind : null);
    },
  );

  test.each([
    ["won", "theyMissedMate"],
    ["drew", "theyMissedMate"],
    ["lost", null],
  ])("tells a player who %s about the mate that the opponent missed: %s", (result, kind) => {
    expect(settledKind({ ...afterTheirChance, result })).toEqual(kind);
  });

  test("shows the card that Stockfish's answer would have given", () => {
    const request = toLichessRequest(finishedGame("missedMate"));

    expect(createSettledCard(readGame(request))).toEqual(createCheckedCard(request));
  });
});

test("works without clocks", () => {
  const request = { ...toChesscomRequest(finishedGame("whereTurned")), clocks: [] };

  const { hook } = createCard(request);

  expect(hook).toMatchObject({ kind: "whereTurned" });
  expect(hook.yourClock).toBeUndefined();
});

test("shows nothing when the moves don't replay, or the game is very short", () => {
  const request = toChesscomRequest(finishedGame("whereTurned"));

  expect(createCard({ ...request, moves: ["e4", "e5", "Ke3"] })).toBeNull();
  expect(createCard({ ...request, moves: request.moves.slice(0, 6), clocks: [] })).toBeNull();
});
