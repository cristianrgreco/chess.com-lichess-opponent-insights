import { createGame } from "../src/game.js";
import { decodeGame, encodeGame } from "../src/handoff.js";
import { readGames, toGame } from "./support/games.js";
import { recordedGame } from "./support/recorded-analysis.js";
import { LINK_FROM_1_9_1 } from "./support/released-links.js";

test("a link carries every game, with its clocks", () => {
  for (const data of readGames().slice(0, 60)) {
    const game = toGame(data);
    const decoded = decodeGame({ site: game.site, id: game.id, hash: `#${encodeGame(game)}` });

    expect(decoded.moves.map(({ uci }) => uci)).toEqual(game.moves.map(({ uci }) => uci));
    expect(decoded.players).toEqual(game.players);
    expect(decoded).toMatchObject({ side: game.side, result: game.result, ending: game.ending });
    decoded.moves.forEach(({ clock }, ply) => expect(clock).toBeCloseTo(game.moves[ply].clock, 1));
  }
});

test("still reads the links that version 1.9.1 of the extension makes", () => {
  const { pathname, hash } = new URL(LINK_FROM_1_9_1, "https://example.com");
  const [, site, id] = pathname.split("/");
  const played = recordedGame("lichess-149");

  expect(decodeGame({ site, id, hash })).toEqual({
    ...played,
    recorded: undefined,
    speed: null,
    players: { you: { name: "Some_body-1", rating: 1852 }, opponent: { name: "Opponent", rating: 1765 } },
    finalClock: 7.3,
  });
  expect(played.moves.filter(({ uci }) => uci[4]).map(({ uci }) => uci)).toEqual(["e2e1q", "a7a8q", "g2g1q"]);
});

test("a link carries how much time was left at the end", () => {
  const data = readGames().find(({ timeControl, clocks }) => timeControl && clocks.length > 0);
  const game = { ...toGame(data), finalClock: 7.3 };

  expect(decodeGame({ site: game.site, id: game.id, hash: encodeGame(game) }).finalClock).toEqual(7.3);
});

test("a link carries when the game ended, to the second, if that's known", () => {
  const game = toGame(readGames()[0]);
  const decode = (hash) => decodeGame({ site: game.site, id: game.id, hash });
  const ended = Date.UTC(2026, 11, 28, 3, 12, 44);

  expect(decode(encodeGame({ ...game, playedAt: ended + 300 })).playedAt).toEqual(ended);
  expect(decode(encodeGame({ ...game, playedAt: null }))).not.toHaveProperty("playedAt");
});

test("keeps the link short", () => {
  const lengths = readGames()
    .map((data) => encodeGame(toGame(data)).length)
    .toSorted((a, b) => a - b);

  expect(lengths[Math.floor(lengths.length / 2)]).toBeLessThan(600);
  expect(lengths.at(-1)).toBeLessThan(2500);
});

test("carries a promotion", () => {
  const moves = ["h4", "g5", "hxg5", "h6", "gxh6", "Nf6", "h7", "Rg8", "hxg8=N"];
  const game = createGame({
    site: "chesscom",
    id: "1",
    side: "white",
    result: "won",
    ending: "resignation",
    players: { you: { name: "You", rating: 900 }, opponent: { name: "Them", rating: null } },
    moves,
  });

  const decoded = decodeGame({ site: "chesscom", id: "1", hash: encodeGame(game) });

  expect(decoded.moves.map(({ san }) => san)).toEqual(moves);
  expect(decoded.players.opponent.rating).toBeNull();
  expect(decoded.initial).toBeNull();
});

test.each([[""], ["#side=white"], ["#side=purple&moves=MM"], ["#side=white&result=won&moves=AAAA"]])(
  "doesn't accept %s",
  (hash) => {
    expect(decodeGame({ site: "lichess", id: "abcd1234", hash })).toBeNull();
  },
);

test("carries a player without a name as nobody, not as null", () => {
  const game = {
    ...toGame(readGames()[0]),
    players: { you: { name: null, rating: 1500 }, opponent: { name: null, rating: null } },
  };

  expect(decodeGame({ site: game.site, id: game.id, hash: encodeGame(game) }).players).toEqual(game.players);
});

test("remembers that a game was a daily one, which has another address", () => {
  const game = { ...toGame(readGames()[0]), speed: "daily" };

  expect(decodeGame({ site: game.site, id: game.id, hash: encodeGame(game) }).speed).toEqual("daily");
});
