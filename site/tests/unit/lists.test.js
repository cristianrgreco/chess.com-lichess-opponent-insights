import {
  hasOlder,
  horizonOf,
  isReadable,
  joinLists,
  lateGames,
  leastReadPlayer,
  shownGames,
  withOlderSaved,
} from "@/library/lists.js";

const game = (id, playedAt, site = "chesscom") => ({ site, id, side: "white", moves: [{ uci: "e2e4" }], playedAt });
const idsOf = (games) => games.map(({ id }) => id).join("");

test("lists a game from a card until the site has it, for a day at most", () => {
  const HOUR = 60 * 60_000;
  const [now, dayOld] = [game("b", Date.now()), game("a", Date.now() - 25 * HOUR)];

  expect(idsOf(lateGames({ handed: [now, dayOld] }))).toEqual("b");
  expect(idsOf(lateGames({ handed: [now, dayOld], games: [now] }))).toEqual("");
  expect(lateGames({})).toEqual([]);
});

describe("joining the newest games with the saved ones", () => {
  const known = { games: [game("c", 3), game("b", 2), game("a", 1)], next: 1 };

  test("keeps older games that were loaded before", () => {
    const joined = joinLists(known, { games: [game("e", 5), game("d", 4), game("c", 3)], next: 3 });

    expect(idsOf(joined.games)).toEqual("edcba");
    expect(joined.next).toEqual(1);
  });

  test("lists a game once when its ending has a better name now", () => {
    const draw = (ending) => ({ ...game("c", 3), result: "drew", ending });
    const saved = { games: [draw("other"), game("b", 2)], next: 2 };

    expect(joinLists(saved, { games: [draw("agreement")], next: 3 }).games).toEqual([draw("agreement"), game("b", 2)]);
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

describe("saving a list that another tab may have saved too", () => {
  const list = { games: [game("e", 5), game("d", 4)], next: 4, since: 5 };

  test.each([
    ["more older games", { games: [game("d", 4), game("c", 3)], next: 3 }, "edc", 3],
    ["every older game", { games: [game("d", 4), game("a", 1)], next: null }, "eda", null],
    ["fewer older games", { games: [game("e", 5)], next: 5 }, "ed", 4],
    ["only games from before a gap", { games: [game("b", 2), game("a", 1)], next: 1 }, "ed", 4],
    ["nothing yet", undefined, "ed", 4],
  ])("copes when the other has %s", (_, saved, ids, next) => {
    const joined = withOlderSaved(list, saved);

    expect(idsOf(joined.games)).toEqual(ids);
    expect(joined).toMatchObject({ next, since: 5 });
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
