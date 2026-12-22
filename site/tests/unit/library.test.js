import { forgetLibrary, loadOlder, openLibrary, retry, showSavedGames } from "@/library/library.js";
import { hasOlder, shownGames } from "@/library/lists.js";
import { PROBLEMS, readGames, SiteError } from "@/library/sites.js";
import { getLibrary } from "@/library/store.js";
import { readList, saveList } from "@/storage/saved.js";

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

describe("reading a player's games", () => {
  beforeEach(forgetLibrary);

  test("shows the saved games while the site is asked for newer ones, then saves them all", async () => {
    const latest = Promise.withResolvers();
    readList.mockResolvedValueOnce({ games: [game("a", 1)], next: null });
    readGames.mockReturnValue(latest.promise);
    const opened = openLibrary({ chesscom: "somebody" });
    await vi.waitFor(() => expect(readGames).toHaveBeenCalled());
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("a");

    const joined = { games: [game("b", 2), game("a", 1)], next: null };
    latest.resolve(joined);
    await opened;

    expect(idsOf(shownGames(getLibrary().lists))).toEqual("ba");
    expect(saveList).toHaveBeenLastCalledWith("chesscom", "somebody", joined);
  });

  test("shows saved games without asking the sites", async () => {
    readList.mockResolvedValueOnce({ games: [game("a", 1)], next: null });
    await showSavedGames({ chesscom: "somebody", lichess: "" });

    expect(idsOf(shownGames(getLibrary().lists))).toEqual("a");
    expect(getLibrary().areStoriesReady).toBe(true);
    expect(readGames).not.toHaveBeenCalled();
  });

  test("asks a site again after a minute, or when the player tries again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    readGames.mockResolvedValue({ games: [game("a", 1)], next: null });
    const open = () => openLibrary({ chesscom: "somebody" });
    await open();
    await open();
    expect(readGames).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 60_000);
    await open();
    expect(readGames).toHaveBeenCalledTimes(2);

    retry();
    await vi.waitFor(() => expect(getLibrary().isChecking).toBe(false));
    expect(readGames).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  test.each([
    [new SiteError(PROBLEMS.notFound), "notFound"],
    [new TypeError("Something else"), "unknown"],
  ])("says what went wrong with one site, and still shows the other: %s", async (err, problem) => {
    readGames.mockImplementation(async ({ site }) => {
      if (site === "chesscom") throw err;
      return { games: [game("a", 1, "lichess")], next: null };
    });
    await openLibrary({ chesscom: "somebody", lichess: "somebody" });

    expect(getLibrary().lists.chesscom).toEqual({ problem });
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("a");
  });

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
});
