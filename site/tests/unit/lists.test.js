import { hasOlder, horizonOf, isReadable, joinLists, leastReadPlayer, shownGames } from "@/library/lists.js";

const game = (id, playedAt, site = "chesscom") => ({ site, id, side: "white", moves: [{ uci: "e2e4" }], playedAt });
const idsOf = (games) => games.map(({ id }) => id).join("");

describe("joining the newest games with the saved ones", () => {
  const known = { games: [game("c", 3), game("b", 2), game("a", 1)], next: 1 };

  test("keeps older games that were loaded before", () => {
    const joined = joinLists(known, { games: [game("e", 5), game("d", 4), game("c", 3)], next: 3 });

    expect(idsOf(joined.games)).toEqual("edcba");
    expect(joined.next).toEqual(1);
  });

  test("changes nothing when there's nothing new", () => {
    expect(joinLists(known, { games: [game("c", 3), game("b", 2)], next: 2 })).toEqual(known);
  });

  test("remembers when the newest game started, even when nothing new came", () => {
    const [found, nothing] = [[game("d", 4), game("c", 3)], []].map((games) => ({ games, next: null }));

    expect(joinLists({ ...known, since: 30 }, { ...found, since: 40 }).since).toEqual(40);
    expect(joinLists(known, { games: [game("c", 3)], next: null, since: 30 }).since).toEqual(30);
    expect(joinLists({ ...known, since: 30 }, nothing).since).toEqual(30);
  });

  test("copes with a site that has only failed so far", () => {
    const latest = { games: [game("a", 1)], next: null };

    expect(joinLists({ problem: "noAnswer" }, latest)).toBe(latest);
  });

  test("starts again when games in between are missing", () => {
    const latest = { games: [game("z", 26), game("y", 25)], next: 25 };

    expect(joinLists(known, latest)).toBe(latest);
  });
});

test("doesn't show a gap where only one site has been read", () => {
  const lists = {
    chesscom: { games: [game("d", 40), game("c", 30)], next: 30 },
    lichess: { games: [game("b", 35, "lichess"), game("a", 10, "lichess")], next: 10 },
  };

  expect(horizonOf(lists)).toEqual(30);
  expect(idsOf(shownGames(lists))).toEqual("dbc");
  expect(idsOf(shownGames({ ...lists, chesscom: { ...lists.chesscom, next: null } }))).toEqual("dbca");
});

test("offers older games while either site has more", () => {
  const finished = { games: [game("a", 90, "lichess")], next: null };

  expect(hasOlder({ chesscom: { games: [], next: 100 }, lichess: finished })).toBe(true);
  expect(hasOlder({ chesscom: { problem: "busy" }, lichess: finished })).toBe(false);
});

test("loads older games from the site that has gone back the least", () => {
  const players = [
    ["chesscom", "somebody"],
    ["lichess", "somebody"],
  ];
  const chesscom = { games: [game("a", 90), game("b", 60)], next: 60 };
  const lichess = { games: [game("c", 80, "lichess")], next: 80 };

  expect(leastReadPlayer(players, { chesscom, lichess })).toEqual(["lichess", "somebody"]);
  expect(leastReadPlayer(players, { chesscom, lichess: { ...lichess, next: null } })).toEqual(["chesscom", "somebody"]);
  expect(leastReadPlayer(players, { chesscom: { games: [], next: 100 }, lichess })).toEqual(["chesscom", "somebody"]);
  expect(leastReadPlayer(players, { chesscom: { problem: "busy" } })).toBeUndefined();
});

test("leaves out games that are too short to explain", () => {
  const withMoves = (count) => ({ moves: Array(count).fill({ uci: "e2e4" }) });

  expect(isReadable(withMoves(9))).toBe(false);
  expect(isReadable(withMoves(10))).toBe(true);
});
