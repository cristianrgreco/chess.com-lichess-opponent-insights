import { prepareStockfish } from "@/engine/stockfish-files.js";
import { isConnectionFast } from "@/library/connection.js";
import { forgetLibrary, handOver, loadOlder, openLibrary, retry, showSavedGames } from "@/library/library.js";
import { hasOlder, lateGames, shownGames } from "@/library/lists.js";
import { readInBackground } from "@/library/background-reading.js";
import { PROBLEMS, readGames, SiteError } from "@/library/sites.js";
import { getLibrary, subscribe } from "@/library/store.js";
import { keyOf, readAnalysis, readHanded, readList, updateHanded, updateList } from "@/storage/saved.js";

vi.mock("@/engine/stockfish-files.js", () => ({ prepareStockfish: vi.fn() }));
vi.mock("@/library/connection.js", () => ({ isConnectionFast: vi.fn(() => true) }));
vi.mock("@/library/sites.js", async (original) => ({ ...(await original()), readGames: vi.fn() }));
vi.mock("@/library/background-reading.js", async (original) => ({ ...(await original()), readInBackground: vi.fn() }));
vi.mock("@/storage/saved.js", async (original) => ({
  ...(await original()),
  readList: vi.fn(async () => undefined),
  updateList: vi.fn(async () => {}),
  readHanded: vi.fn(async () => undefined),
  updateHanded: vi.fn(async () => {}),
  readAnalysis: vi.fn(async () => undefined),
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
const listSaved = ([site, username, change], before) => ({ site, username, ...change(before) });
const lastSaved = (before) => listSaved(updateList.mock.lastCall, before);

describe("a game that the card handed over", () => {
  const MINUTE = 60_000;
  const minutesAgo = (minutes) => Date.now() - minutes * MINUTE;
  const played = (id, playedAt, { name = "Somebody", site = "chesscom" } = {}) => ({
    ...game(id, playedAt, site),
    players: { you: { name }, opponent: {} },
  });
  const listed = () => idsOf(shownGames(getLibrary().lists));
  const late = () => idsOf(lateGames(getLibrary().lists.chesscom));

  beforeEach(() => {
    forgetLibrary();
    updateHanded.mockClear();
  });

  test("is listed at once, and only once when Chess.com has it", async () => {
    readGames.mockResolvedValueOnce({ games: [game("a", minutesAgo(90))], next: null });
    const opened = openLibrary({ chesscom: "somebody" });
    const justPlayed = played("b", minutesAgo(2));
    handOver(justPlayed);
    expect(listed()).toEqual("b");
    await opened;
    expect([listed(), late()]).toEqual(["ba", "b"]);

    readGames.mockResolvedValueOnce({ games: [justPlayed, game("a", minutesAgo(90))], next: null });
    retry();
    await vi.waitFor(() => expect(getLibrary().isChecking).toBe(false));

    expect([listed(), late()]).toEqual(["ba", ""]);
  });

  test("is kept for the next visit, with the others of the last day", async () => {
    readGames.mockResolvedValue({ games: [], next: null });
    await openLibrary({ chesscom: "somebody" });
    handOver(played("c", minutesAgo(2)));

    const [site, username, change] = updateHanded.mock.lastCall;
    const known = [played("c", minutesAgo(2)), played("b", minutesAgo(30)), played("a", minutesAgo(25 * 60))];
    expect([site, username.toLowerCase(), idsOf(change()), idsOf(change(known))]).toEqual([
      "chesscom",
      "somebody",
      "c",
      "cb",
    ]);
  });

  test("shows in a tab that was open before, once the player comes back to it", async () => {
    readGames.mockResolvedValue({ games: [game("a", minutesAgo(90))], next: null });
    await openLibrary({ chesscom: "somebody" });
    expect(listed()).toEqual("a");

    readHanded.mockResolvedValueOnce([played("b", minutesAgo(2))]);
    await openLibrary({ chesscom: "somebody" });

    expect(listed()).toEqual("ba");
  });

  test("shows with its story and the others of today, whichever is there first", async () => {
    const saved = Promise.withResolvers();
    readHanded.mockReturnValueOnce(saved.promise);
    readAnalysis.mockImplementation(async (read) => ({ story: { kind: read.id } }));
    readGames.mockResolvedValue({ games: [], next: null });
    const opened = openLibrary({ chesscom: "somebody" });
    handOver(played("b", minutesAgo(2)));
    saved.resolve([played("a", minutesAgo(30))]);
    await opened;
    readAnalysis.mockImplementation(async () => undefined);

    expect(listed()).toEqual("ba");
    expect([...getLibrary().stories.values()].map(({ story }) => story.kind)).toEqual(["a"]);
  });

  test("doesn't hide that Chess.com failed on a first visit", async () => {
    const saved = Promise.withResolvers();
    readList.mockReturnValueOnce(saved.promise);
    readGames.mockRejectedValue(new SiteError(PROBLEMS.noAnswer));
    const opened = openLibrary({ chesscom: "somebody" });
    handOver(played("b", minutesAgo(2)));
    saved.resolve(undefined);
    await opened;
    await openLibrary({ chesscom: "somebody" });

    expect(getLibrary().lists.chesscom.problem).toEqual(PROBLEMS.noAnswer);
    expect(listed()).toEqual("b");
  });

  test.each([
    ["it's another player's", () => played("b", minutesAgo(2), { name: "Another" })],
    ["it has no player's name", () => played("b", minutesAgo(2), { name: null })],
    ["the card didn't say when it ended", () => played("b", undefined)],
    ["the time isn't one", () => played("b", NaN)],
    ["it's an old game", () => played("b", minutesAgo(25 * 60))],
    ["it's from far in the future", () => played("b", minutesAgo(-25 * 60))],
    ["it's from Lichess, which lists a game at once", () => played("b", minutesAgo(2), { site: "lichess" })],
  ])("isn't added when %s", async (_, create) => {
    readGames.mockResolvedValue({ games: [], next: null });
    await openLibrary({ chesscom: "somebody", lichess: "somebody" });
    handOver(create());

    expect(listed()).toEqual("");
    expect(updateHanded).not.toHaveBeenCalled();
  });
});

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
    expect(lastSaved()).toMatchObject({ site: "chesscom", username: "somebody", ...joined });
  });

  test("never shows a saved game without its saved story", async () => {
    const [known, late] = [game("a", 1), game("b", 2)];
    readList.mockResolvedValueOnce({ games: [known], next: null });
    readAnalysis.mockImplementation(async (read) => ({ story: { kind: read.id } }));
    readGames.mockResolvedValue({ games: [late, known], next: null });
    const seen = [];
    const stop = subscribe(() => {
      const { lists, stories } = getLibrary();
      seen.push(shownGames(lists).map((shown) => stories.get(keyOf(shown))?.story.kind));
    });
    await openLibrary({ chesscom: "somebody" });
    stop();
    readAnalysis.mockImplementation(async () => undefined);

    expect(seen).toContainEqual(["a"]);
    expect(seen.at(-1)).toEqual(["b", "a"]);
    expect(seen.flat()).not.toContain(undefined);
  });

  test("asks only for what's newer than the saved games", async () => {
    const since = 1_796_999_000_000;
    readList.mockResolvedValueOnce({ games: [game("a", 1, "lichess")], next: null, since });
    readGames.mockResolvedValue({ games: [], next: null });
    await openLibrary({ lichess: "somebody" });

    expect(readGames).toHaveBeenLastCalledWith(expect.objectContaining({ site: "lichess", since, newestKnown: 1 }));
    expect(lastSaved()).toMatchObject({ site: "lichess", username: "somebody", since });
  });

  test("asks for everything when none of the saved games could be shown", async () => {
    readList.mockResolvedValueOnce({ games: [], next: 5, since: 9 });
    readGames.mockResolvedValue({ games: [], next: 5, since: 9 });
    await openLibrary({ lichess: "somebody" });

    expect(readGames).toHaveBeenLastCalledWith(expect.objectContaining({ since: undefined, newestKnown: undefined }));
  });

  test("starts reading one site's games while the other hasn't answered", async () => {
    const slow = Promise.withResolvers();
    readGames.mockImplementation(({ site }) =>
      site === "lichess" ? slow.promise : Promise.resolve({ games: [game("a", 1)], next: null }),
    );
    const opened = openLibrary({ chesscom: "somebody", lichess: "somebody" });
    await vi.waitFor(() => expect(getLibrary().asking).toEqual(new Set(["lichess"])));
    const reading = readInBackground.mock.calls.length;
    expect(idsOf(shownGames(getLibrary().lists))).toEqual("a");
    expect(getLibrary().isChecking).toBe(true);
    expect(reading).toBeGreaterThan(1);

    slow.resolve({ games: [game("b", 2, "lichess")], next: null });
    await opened;

    expect(readInBackground.mock.calls.length).toBeGreaterThan(reading);
    expect(getLibrary()).toMatchObject({ asking: new Set(), isChecking: false });
  });

  test("downloads Stockfish while a site is asked for a player's first games", async () => {
    const latest = Promise.withResolvers();
    readGames.mockReturnValue(latest.promise);
    const opened = openLibrary({ chesscom: "somebody" });
    await vi.waitFor(() => expect(readGames).toHaveBeenCalled());

    expect(prepareStockfish).toHaveBeenCalledTimes(1);
    latest.resolve({ games: [], next: null });
    await opened;
  });

  test.each([
    ["the connection is slow, so the games come first", { isFast: false, list: undefined }],
    ["the player's games are saved, because there may be nothing to read", { isFast: true, list: { games: [] } }],
  ])("leaves Stockfish until it's needed when %s", async (_, { isFast, list }) => {
    isConnectionFast.mockReturnValueOnce(isFast);
    readList.mockResolvedValueOnce(list);
    readGames.mockResolvedValue({ games: [], next: null });
    await openLibrary({ chesscom: "somebody" });

    expect(prepareStockfish).not.toHaveBeenCalled();
  });

  test("leaves Stockfish until it's needed when only one of the sites never gave a list", async () => {
    readList.mockResolvedValueOnce({ games: [game("a", 1)], next: null }).mockResolvedValueOnce(undefined);
    readGames.mockRejectedValue(new SiteError(PROBLEMS.notFound));
    await openLibrary({ chesscom: "somebody", lichess: "nobody" });

    expect(prepareStockfish).not.toHaveBeenCalled();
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
    const seen = [];
    const stop = subscribe(() => seen.push(getLibrary().asking.size));
    await open();
    stop();
    expect(readGames).toHaveBeenCalledTimes(1);
    expect(new Set(seen)).toEqual(new Set([0]));

    vi.setSystemTime(Date.now() + 60_000);
    await open();
    expect(readGames).toHaveBeenCalledTimes(2);

    retry();
    await vi.waitFor(() => expect(getLibrary().isChecking).toBe(false));
    expect(readGames).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  test("asks a site that failed again only after a minute, or when the player tries again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    readGames.mockRejectedValue(new SiteError(PROBLEMS.notFound));
    const open = () => openLibrary({ chesscom: "somebody" });
    await open();
    await open();
    expect(readGames).toHaveBeenCalledTimes(1);
    expect(getLibrary().lists.chesscom).toEqual({ problem: "notFound" });

    retry();
    await vi.waitFor(() => expect(getLibrary().isChecking).toBe(false));
    vi.setSystemTime(Date.now() + 60_000);
    await open();
    expect(readGames).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  test("keeps the older games that another tab has saved since", async () => {
    const known = [game("d", 4), game("c", 3)];
    readList.mockResolvedValueOnce({ games: known, next: 3 });
    readGames.mockResolvedValue({ games: [game("e", 5), game("d", 4)], next: 4 });
    await openLibrary({ chesscom: "somebody" });

    const { games, next } = lastSaved({ games: [...known, game("b", 2), game("a", 1)], next: 1 });
    expect(idsOf(games)).toEqual("edcba");
    expect(next).toEqual(1);
  });

  test("saves the newest 300, and that the others are still to be asked for", async () => {
    const played = Array.from({ length: 301 }, (_, i) => game(String(i), 1000 - i));
    readGames.mockResolvedValue({ games: played, next: null });
    await openLibrary({ chesscom: "somebody" });

    const { games, next } = lastSaved();
    expect(games).toEqual(played.slice(0, 300));
    expect(next).toEqual(played[299].playedAt);
  });

  test("asks a site that failed again once a username has changed, because its problem is forgotten", async () => {
    readGames.mockImplementation(async ({ site }) => {
      if (site === "lichess") throw new SiteError(PROBLEMS.noAnswer);
      return { games: [], next: null };
    });
    await openLibrary({ chesscom: "typo", lichess: "somebody" });
    await openLibrary({ chesscom: "right", lichess: "somebody" });

    expect(getLibrary().lists.lichess).toMatchObject({ problem: PROBLEMS.noAnswer });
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
    const opened = [];
    for (const username of ["one", "two", "one"]) {
      opened.push(openLibrary({ chesscom: username }));
      await vi.waitFor(() => expect(pages).toHaveLength(opened.length));
    }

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

  test("keeps a site's saved games when the other player changes before the site has answered", async () => {
    const saved = { games: [game("b", 2, "lichess"), game("a", 1, "lichess")], next: 1, since: 2 };
    const late = { games: [game("c", 3, "lichess")], next: null, since: 3 };
    const [early, secondRead] = [Promise.withResolvers(), Promise.withResolvers()];
    readList.mockResolvedValueOnce(saved);
    readGames.mockReturnValueOnce(early.promise);
    const first = openLibrary({ lichess: "somebody" });
    await vi.waitFor(() => expect(readGames).toHaveBeenCalled());
    updateList.mockClear();

    readList.mockImplementation((site) => (site === "lichess" ? secondRead.promise : Promise.resolve(undefined)));
    readGames.mockImplementation(async ({ site }) => (site === "lichess" ? late : { games: [], next: null }));
    const second = openLibrary({ chesscom: "other", lichess: "somebody" });
    early.resolve(late);
    await first;
    secondRead.resolve(saved);
    await second;
    readList.mockImplementation(async () => undefined);

    expect(idsOf(shownGames(getLibrary().lists))).toEqual("cba");
    const saves = updateList.mock.calls.map((call) => listSaved(call, saved)).filter(({ site }) => site === "lichess");
    expect(new Set(saves.map(({ games }) => idsOf(games)))).toEqual(new Set(["cba"]));
  });

  test("leaves no gap when a new list replaces the one whose older games were asked for", async () => {
    const latest = Promise.withResolvers();
    const older = Promise.withResolvers();
    readList.mockResolvedValueOnce({ games: [game("c", 3), game("b", 2)], next: 2 });
    readGames.mockImplementation(({ before }) => {
      if (!before) return latest.promise;
      if (before === 2) return older.promise;
      return Promise.resolve({ games: [game("e", 5), game("d", 4), game("c", 3)], next: null });
    });
    const opened = openLibrary({ chesscom: "somebody" });
    await vi.waitFor(() => expect(readGames).toHaveBeenCalled());
    const loading = loadOlder();
    await vi.waitFor(() => expect(readGames).toHaveBeenCalledTimes(2));

    latest.resolve({ games: [game("g", 7), game("f", 6)], next: 6 });
    await opened;
    older.resolve({ games: [game("a", 1)], next: null });
    await loading;

    expect(idsOf(shownGames(getLibrary().lists))).toEqual("gfedc");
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

test("lists a game once when a site sends it again with the older ones", async () => {
  forgetLibrary();
  const [newer, last, older] = [game("c", 3, "lichess"), game("b", 2, "lichess"), game("a", 1, "lichess")];
  readGames.mockResolvedValueOnce({ games: [newer, { ...last, ending: "other" }], next: 2 });
  await openLibrary({ lichess: "somebody" });
  readGames.mockResolvedValueOnce({ games: [last, older], next: null });

  await loadOlder();

  expect(idsOf(shownGames(getLibrary().lists))).toEqual("cba");
});
