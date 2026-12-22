import {
  forgetLibrary,
  getLibrary,
  hasOlder,
  horizonOf,
  joinLists,
  loadOlder,
  openLibrary,
  shownGames,
} from "@/library/library.js";
import { PROBLEMS, readGames, SiteError } from "@/library/sites.js";

vi.mock("@/library/sites.js", async (original) => ({ ...(await original()), readGames: vi.fn() }));
vi.mock("@/storage/saved.js", async (original) => ({
  ...(await original()),
  readList: vi.fn(async () => undefined),
  saveList: vi.fn(async () => {}),
  readStory: vi.fn(async () => undefined),
}));

const game = (id, playedAt, site = "chesscom") => ({
  site,
  id,
  side: "white",
  moves: [{ uci: "e2e4" }],
  playedAt,
  players: { you: {}, opponent: {} },
});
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

describe("reading a player's games", () => {
  beforeEach(forgetLibrary);

  test("is still checking the new player's games when the old player's arrive", async () => {
    const pages = { one: Promise.withResolvers(), two: Promise.withResolvers() };
    readGames.mockImplementation(({ username }) => pages[username].promise);
    const first = openLibrary({ chesscom: "one" });
    const second = openLibrary({ chesscom: "two" });

    pages.one.resolve({ games: [game("a", 1)], next: null });
    await first;
    expect(getLibrary()).toMatchObject({ isChecking: true, lists: {} });

    pages.two.resolve({ games: [game("b", 2)], next: null });
    await second;
    expect(getLibrary().isChecking).toBe(false);
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("b");
  });

  test("keeps checking after a change of player and back", async () => {
    const pages = [];
    readGames.mockImplementation(() => {
      pages.push(Promise.withResolvers());
      return pages.at(-1).promise;
    });
    const opened = ["one", "two", "one"].map((username) => openLibrary({ chesscom: username }));
    await vi.waitFor(() => expect(pages).toHaveLength(3));

    pages[0].reject(new Error("No answer"));
    await opened[0];

    expect(getLibrary().isChecking).toBe(true);
    pages.forEach(({ resolve }) => resolve({ games: [], next: null }));
    await Promise.all(opened);
    expect(getLibrary().isChecking).toBe(false);
  });

  const PAGES = {
    chesscom: [
      { games: [], next: 100 },
      { games: [], next: 40 },
      { games: [game("d", 20)], next: null },
    ],
    lichess: [
      { games: [game("a", 90, "lichess")], next: 89 },
      { games: [game("b", 60, "lichess"), game("c", 30, "lichess")], next: null },
    ],
  };
  const readPages = () => {
    const left = structuredClone(PAGES);
    readGames.mockImplementation(async ({ site }) => left[site].shift());
  };

  test("gets older games from both sites when Chess.com's last months had none", async () => {
    readPages();
    await openLibrary({ chesscom: "somebody", lichess: "somebody" });
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("a");

    await loadOlder();

    expect(getLibrary().olderProblem).toBeNull();
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("abcd");
    expect(hasOlder(getLibrary().lists)).toBe(false);
  });

  test("is still loading the new player's older games when the old player's arrive", async () => {
    const newest = { one: { games: [game("b", 2)], next: 2 }, two: { games: [game("d", 4)], next: 4 } };
    const older = { one: Promise.withResolvers(), two: Promise.withResolvers() };
    readGames.mockImplementation(async ({ username, before }) => (before ? older[username].promise : newest[username]));
    await openLibrary({ chesscom: "one" });
    const first = loadOlder();
    await openLibrary({ chesscom: "two" });
    const second = loadOlder();

    older.one.reject(new SiteError(PROBLEMS.busy));
    await first;
    expect(getLibrary()).toMatchObject({ isLoadingOlder: true, olderProblem: null });

    older.two.resolve({ games: [game("c", 3)], next: null });
    await second;
    expect(getLibrary().isLoadingOlder).toBe(false);
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("dc");
  });

  test("offers older games while either site has more", () => {
    const finished = { games: [game("a", 90, "lichess")], next: null };

    expect(hasOlder({ chesscom: { games: [], next: 100 }, lichess: finished })).toBe(true);
    expect(hasOlder({ chesscom: { problem: "busy" }, lichess: finished })).toBe(false);
  });
});
