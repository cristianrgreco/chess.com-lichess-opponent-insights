import { createGame } from "../src/game.js";
import { decodeGame, encodeGame } from "../src/handoff.js";
import { readGames, toGame } from "./support/games.js";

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

test("a link carries how much time was left at the end", () => {
  const data = readGames().find(({ timeControl, clocks }) => timeControl && clocks.length > 0);
  const game = { ...toGame(data), finalClock: 7.3 };

  expect(decodeGame({ site: game.site, id: game.id, hash: encodeGame(game) }).finalClock).toEqual(7.3);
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
