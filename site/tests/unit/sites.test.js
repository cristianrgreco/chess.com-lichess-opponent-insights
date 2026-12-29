const LICHESS_GAME = {
  id: "abcd1234",
  variant: "standard",
  status: "resign",
  winner: "white",
  speed: "blitz",
  rated: true,
  lastMoveAt: 1_797_000_000_000,
  clock: { initial: 180, increment: 0 },
  players: { white: { user: { name: "Somebody" }, rating: 1500 }, black: { user: { name: "Opponent" }, rating: 1510 } },
  moves: "e4 e5 Nf3",
  clocks: [18000, 17900, 17800],
};

const chesscomGame = (id, { speed = "blitz", rules = "chess", time = 1 } = {}) => ({
  url: `https://www.chess.com/game/live/${id}`,
  rules,
  time_class: speed,
  time_control: "180",
  rated: true,
  end_time: time,
  white: { username: "Somebody", rating: 1500, result: "win" },
  black: { username: "Opponent", rating: 1510, result: "resigned" },
  pgn: '[Event "Live Chess"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:59]} 1-0',
});

const answer = (body, status = 200) => ({
  ok: status < 400,
  status,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
});

const ARCHIVES = "https://api.chess.com/pub/player/somebody/games/archives";
const month = (number) => `https://api.chess.com/pub/player/somebody/games/2026/${number}`;
let pages;
let PROBLEMS, readGame, readGames;

beforeEach(async () => {
  vi.resetModules();
  ({ PROBLEMS, readGame, readGames } = await import("@/library/sites.js"));
  pages = {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => pages[String(url)] ?? answer({}, 404)),
  );
});
afterEach(() => vi.unstubAllGlobals());

const requested = () => fetch.mock.calls.map(([url]) => String(url));

test("reads the newest Chess.com games first, and only as many months as it needs", async () => {
  pages[ARCHIVES] = answer({ archives: [month(10), month(11), month(12)] });
  pages[month(12)] = answer({ games: [chesscomGame(1, { time: 1 }), chesscomGame(2, { time: 2 })] });
  pages[month(11)] = answer({ games: [chesscomGame(3)] });

  const { games, next } = await readGames({ site: "chesscom", username: "Somebody", most: 3 });

  expect(games.map(({ id }) => id)).toEqual(["2", "1", "3"]);
  expect(requested()).not.toContain(month(10));
  expect(next).toEqual(1000);
});

test("reads back to the newest game it knows, however many Chess.com games there are since", async () => {
  const games = Array.from({ length: 60 }, (_, i) => chesscomGame(i + 1, { time: i + 1 }));
  pages[ARCHIVES] = answer({ archives: [month(12)] });
  pages[month(12)] = answer({ games });
  const read = (newestKnown) => readGames({ site: "chesscom", username: "somebody", most: 30, newestKnown });

  expect((await read(undefined)).games).toHaveLength(30);
  expect((await read(10_000)).games.at(-1).id).toEqual("10");
  expect((await read(50_000)).games).toHaveLength(30);
});

test("stops at 200 games after a long break", async () => {
  const games = Array.from({ length: 250 }, (_, i) => chesscomGame(i + 1, { time: i + 1 }));
  pages[ARCHIVES] = answer({ archives: [month(12)] });
  pages[month(12)] = answer({ games });

  const read = await readGames({ site: "chesscom", username: "somebody", most: 30, newestKnown: 1 });

  expect(read.games).toHaveLength(200);
});

test("reads on from where the last page of Chess.com games ended", async () => {
  const [november, december] = [Date.UTC(2026, 10, 5) / 1000, Date.UTC(2026, 11, 5) / 1000];
  pages[ARCHIVES] = answer({ archives: [month(10), month(11), month(12)] });
  pages[month(11)] = answer({ games: [chesscomGame(1, { time: november }), chesscomGame(2, { time: november + 9 })] });
  pages[month(10)] = answer({ games: [] });

  const page = await readGames({ site: "chesscom", username: "somebody", most: 30, before: (november + 9) * 1000 });

  expect(page.games.map(({ id }) => id)).toEqual(["1"]);
  expect(page.next).toBeNull();
  expect(requested()).not.toContain(month(12));
  expect(december).toBeGreaterThan(november);
});

test("leaves out variants", async () => {
  pages[ARCHIVES] = answer({ archives: [month(12)] });
  pages[month(12)] = answer({
    games: [chesscomGame(2), chesscomGame(3, { rules: "chess960" })],
  });

  const { games } = await readGames({ site: "chesscom", username: "somebody", most: 10 });

  expect(games.map(({ id }) => id)).toEqual(["2"]);
});

test("reads Lichess games in one request", async () => {
  const other = { ...LICHESS_GAME, id: "efgh5678", variant: "atomic" };
  fetch.mockResolvedValue(answer(`${JSON.stringify(LICHESS_GAME)}\n${JSON.stringify(other)}\n`));

  const { games, next } = await readGames({ site: "lichess", username: "somebody", most: 30 });

  expect(games.map(({ id, side, result }) => [id, side, result])).toEqual([["abcd1234", "white", "won"]]);
  expect(requested()).toHaveLength(1);
  expect(requested()[0]).toContain("/api/games/user/somebody?max=30&clocks=true");
  expect(next).toBeNull();
});

test("reads on from before the oldest Lichess game", async () => {
  fetch.mockResolvedValue(answer(JSON.stringify({ ...LICHESS_GAME, createdAt: 1_796_999_000_000 })));

  const { next } = await readGames({ site: "lichess", username: "somebody", most: 1 });
  await readGames({ site: "lichess", username: "somebody", most: 1, before: next });

  expect(next).toEqual(1_796_998_999_999);
  expect(requested()[1]).toContain("&until=1796998999999");
});

test("asks Lichess only for what started since the newest known game, and any that started with it", async () => {
  fetch.mockResolvedValue(answer(JSON.stringify({ ...LICHESS_GAME, createdAt: 1_796_999_000_000 })));
  const ask = (since) => readGames({ site: "lichess", username: "somebody", most: 30, since });

  const { since } = await ask();
  await ask(since);

  expect(requested()[0]).not.toContain("since=");
  expect(requested()[1]).toContain("&since=1796998940000");
  expect(requested().map((url) => new URL(url).searchParams.get("max"))).toEqual(["30", "200"]);
});

test("asks each site for one thing at a time", async () => {
  const waiting = [];
  fetch.mockImplementation((url) => new Promise((resolve) => waiting.push({ url: String(url), resolve })));
  const ask = (site) => readGames({ site, username: "somebody", most: 1 }).catch(() => {});

  ask("lichess");
  ask("lichess");
  ask("chesscom");
  await vi.waitFor(() => expect(waiting).toHaveLength(2));
  expect(waiting.map(({ url }) => new URL(url).host).toSorted()).toEqual(["api.chess.com", "lichess.org"]);

  waiting.find(({ url }) => url.includes("lichess")).resolve(answer(""));
  await vi.waitFor(() => expect(waiting).toHaveLength(3));
});

test("leaves a site alone for a minute after it says there were too many requests", async () => {
  vi.useFakeTimers();
  fetch.mockResolvedValue(answer("", 429));
  const ask = () => readGames({ site: "lichess", username: "somebody", most: 1 });
  await expect(ask()).rejects.toMatchObject({ problem: PROBLEMS.busy });
  fetch.mockResolvedValue(answer(""));

  await expect(ask()).rejects.toMatchObject({ problem: PROBLEMS.busy });
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60_000);
  await expect(ask()).resolves.toMatchObject({ games: [] });
  vi.useRealTimers();
});

test.each([
  [404, "notFound"],
  [429, "busy"],
  [500, "noAnswer"],
])("explains a %i", async (status, problem) => {
  fetch.mockResolvedValue(answer("", status));

  await expect(readGames({ site: "lichess", username: "somebody", most: 1 })).rejects.toMatchObject({ problem });
});

test.each([
  [true, "noAnswer"],
  [false, "offline"],
])("explains a request that got no answer when online is %s", async (isOnline, problem) => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(isOnline);
  fetch.mockRejectedValue(new TypeError("Failed to fetch"));

  await expect(readGames({ site: "lichess", username: "somebody", most: 1 })).rejects.toMatchObject({
    problem,
  });
});

test("never reads a Lichess game that's still being played", async () => {
  fetch.mockResolvedValue(answer({ ...LICHESS_GAME, status: "started" }));

  await expect(readGame({ site: "lichess", id: "abcd1234", username: "somebody" })).rejects.toMatchObject({
    problem: PROBLEMS.unfinished,
  });
});

test("finds one Chess.com game, and says when it isn't there yet", async () => {
  pages[ARCHIVES] = answer({ archives: [month(12)] });
  pages[month(12)] = answer({ games: [chesscomGame(1)] });

  expect(await readGame({ site: "chesscom", id: "1", username: "somebody" })).toMatchObject({ id: "1", side: "white" });
  await expect(readGame({ site: "chesscom", id: "2", username: "somebody" })).rejects.toMatchObject({
    problem: PROBLEMS.notPublished,
  });
});

const NOVEMBER_ENDED = Date.UTC(2026, 11, 1);
const DAY_MS = 24 * 60 * 60_000;
const look = () => readGame({ site: "chesscom", id: "1", username: "somebody" });

function listMonths(...numbers) {
  pages[ARCHIVES] = answer({ archives: numbers.map(month) });
  numbers.forEach((number) => (pages[month(number)] = answer({ games: [chesscomGame(`10${number}`)] })));
}

test("looks for a Chess.com game in every month, whatever the IDs around it", async () => {
  listMonths("09", "10", "11", "12");
  pages[month("10")] = answer({ games: [chesscomGame(1)] });

  await expect(look()).resolves.toMatchObject({ id: "1" });

  expect(requested()).toEqual([ARCHIVES, month("12"), month("11"), month("10")]);
});

test("asked again for a Chess.com game, only looks where it can have appeared since", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOVEMBER_ENDED + 26 * DAY_MS });
  listMonths("10", "11", "12");
  await expect(look()).rejects.toMatchObject({ problem: PROBLEMS.notPublished });
  expect(requested()).toEqual([ARCHIVES, month("12"), month("11"), month("10")]);

  fetch.mockClear();
  await expect(look()).rejects.toMatchObject({ problem: PROBLEMS.notPublished });
  expect(requested()).toEqual([ARCHIVES, month("12")]);

  pages[month("12")] = answer({ games: [chesscomGame(1)] });
  await expect(look()).resolves.toMatchObject({ id: "1" });
  vi.useRealTimers();
});

test("asked again just after the month changed, still looks in the one before", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOVEMBER_ENDED + DAY_MS });
  listMonths("11", "12");
  await expect(look()).rejects.toMatchObject({ problem: PROBLEMS.notPublished });
  pages[month("11")] = answer({ games: [chesscomGame(1)] });

  await expect(look()).resolves.toMatchObject({ id: "1" });
  vi.useRealTimers();
});

test("asks Chess.com once for what a linked game and the list of games both need", async () => {
  listMonths("09", "10", "11", "12");
  pages[month("10")] = answer({ games: [chesscomGame(1)] });
  const list = () => readGames({ site: "chesscom", username: "Somebody", most: 30 });

  const [game, { games }] = await Promise.all([look(), list()]);
  expect(game).toMatchObject({ id: "1" });
  expect(games.map(({ id }) => id)).toEqual(["1012", "1011", "1", "1009"]);
  expect(requested()).toEqual([ARCHIVES, month("12"), month("11"), month("10"), month("09")]);

  fetch.mockClear();
  await list();
  expect(requested()).toEqual([]);
});

test("asks Chess.com again for a linked game that the list of games was read without", async () => {
  listMonths("12");
  await readGames({ site: "chesscom", username: "somebody", most: 30 });
  pages[month("12")] = answer({ games: [chesscomGame(1)] });

  await expect(look()).resolves.toMatchObject({ id: "1" });
});

test("asks Chess.com for the list of games again after a minute, or after a failure", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const list = () => readGames({ site: "chesscom", username: "somebody", most: 30 });
  await expect(list()).rejects.toMatchObject({ problem: PROBLEMS.notFound });
  listMonths("12");
  await expect(list()).resolves.toMatchObject({ games: [{ id: "1012" }] });

  pages[month("12")] = answer({ games: [chesscomGame(1), chesscomGame(2)] });
  await expect(list()).resolves.toMatchObject({ games: [{ id: "1012" }] });
  vi.advanceTimersByTime(60_000);
  await expect(list()).resolves.toMatchObject({ games: [{ id: "1" }, { id: "2" }] });
  vi.useRealTimers();
});
