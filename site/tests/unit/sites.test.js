import { PROBLEMS, readGame, readGames } from "@/games/sites.js";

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
  json: async () => body,
  text: async () => body,
});

const ARCHIVES = "https://api.chess.com/pub/player/somebody/games/archives";
const month = (number) => `https://api.chess.com/pub/player/somebody/games/2026/${number}`;
let pages;

beforeEach(() => {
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

  const games = await readGames({ site: "chesscom", username: "Somebody", most: 3 });

  expect(games.map(({ id }) => id)).toEqual(["2", "1", "3"]);
  expect(requested()).not.toContain(month(10));
});

test("leaves out other speeds and variants", async () => {
  pages[ARCHIVES] = answer({ archives: [month(12)] });
  pages[month(12)] = answer({
    games: [chesscomGame(1, { speed: "bullet" }), chesscomGame(2), chesscomGame(3, { rules: "chess960" })],
  });

  const games = await readGames({ site: "chesscom", username: "somebody", most: 10, speed: "blitz" });

  expect(games.map(({ id }) => id)).toEqual(["2"]);
});

test("reads Lichess games in one request", async () => {
  const other = { ...LICHESS_GAME, id: "efgh5678", variant: "atomic" };
  fetch.mockResolvedValue(answer(`${JSON.stringify(LICHESS_GAME)}\n${JSON.stringify(other)}\n`));

  const games = await readGames({ site: "lichess", username: "somebody", most: 30 });

  expect(games.map(({ id, side, result }) => [id, side, result])).toEqual([["abcd1234", "white", "won"]]);
  expect(requested()).toHaveLength(1);
  expect(requested()[0]).toContain("/api/games/user/somebody?max=30&clocks=true");
});

test.each([
  [404, PROBLEMS.notFound],
  [429, PROBLEMS.busy],
  [500, PROBLEMS.offline],
])("explains a %i", async (status, problem) => {
  fetch.mockResolvedValue(answer("", status));

  await expect(readGames({ site: "lichess", username: "somebody", most: 1 })).rejects.toMatchObject({ problem });
});

test("explains a lost connection", async () => {
  fetch.mockRejectedValue(new TypeError("Failed to fetch"));

  await expect(readGames({ site: "lichess", username: "somebody", most: 1 })).rejects.toMatchObject({
    problem: PROBLEMS.offline,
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
