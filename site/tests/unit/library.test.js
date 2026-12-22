import { horizonOf, joinLists, shownGames } from "@/library/library.js";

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
    expect(joinLists(known, { games: [game("c", 3), game("b", 2)], next: 2 })).toBe(known);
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
