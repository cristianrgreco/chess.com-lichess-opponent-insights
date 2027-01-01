import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { analyseGame } from "@insights/analysis.js";
import { packAnswers } from "@insights/answers.js";
import { encodeGame } from "@insights/handoff.js";
import { App } from "@/App.jsx";
import { DownloadError } from "@/engine/download.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { downloadStockfish, prepareStockfish } from "@/engine/stockfish-files.js";
import { forgetLibrary } from "@/library/library.js";
import { getLibrary } from "@/library/store.js";
import { sendReport } from "@/usage/reports.js";
import { readBoards, readHasExtension, readPlayers, savePlayers } from "@/storage/saved.js";
import { recordedEngine, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { LINK_FROM_1_9_1 } from "../../../insights/tests/support/released-links.js";

vi.mock("@/people/ask-people.js", () => ({ askPeople: () => null }));
vi.mock("@/engine/stockfish-files.js", () => ({
  downloadStockfish: vi.fn(),
  prepareStockfish: vi.fn(),
}));
vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

class SilentWorker {
  postMessage() {}
  terminate() {}
}

const title = (name) => screen.findByRole("heading", { level: 1, name });

function open(address) {
  window.history.replaceState(null, "", address);
  render(<App />);
}
function openCarried(id) {
  const game = recordedGame(id);
  open(`/${game.site}/${id}#${encodeGame(game)}`);
}

beforeEach(() => {
  downloadStockfish.mockResolvedValue({});
});
afterEach(() => vi.unstubAllGlobals());

test("says when a game is too short", async () => {
  openCarried("lichess-193");

  expect(await title("Too short to learn from")).toBeVisible();
});

test("opens a link from version 1.9.1 of the extension on its move, in the player's colours", async () => {
  vi.stubGlobal("Worker", SilentWorker);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("")),
  );
  open(LINK_FROM_1_9_1);

  expect(await screen.findByText("Some_body-1")).toBeVisible();
  const board = screen.getByRole("img", { name: "Chess board" }).closest(".board");
  expect(board.style.getPropertyValue("--square")).toEqual("#f0d9b5");
  expect(board.style.getPropertyValue("--square-dark")).toEqual("#b58863");
  const [pieces] = recordedGame("lichess-149").positions[58].split(" ");
  expect(board.querySelectorAll(".piece")).toHaveLength(pieces.replace(/[^a-z]/gi, "").length);
  expect(sendReport).toHaveBeenCalledWith({ type: "card", hasStockfish: true, version: null, why: null });
  expect(readBoards()).toEqual({ lichess: "f0d9b5-b58863" });
  expect(readPlayers()).toEqual({ lichess: "Some_body-1" });
  expect(readHasExtension()).toBe(true);
});

describe("a Chess.com game that was opened from its card", () => {
  const NOW = Date.UTC(2026, 11, 29, 18, 30);
  const justPlayed = {
    ...recordedGame("chesscom-033"),
    id: "191034944410",
    playedAt: NOW - 120_000,
    players: { you: { name: "Somebody", rating: 1052 }, opponent: { name: "Opponent", rating: 1071 } },
  };
  const toJson = ({ id, playedAt, side, moves }) => ({
    url: `https://www.chess.com/game/live/${id}`,
    rules: "chess",
    time_class: "blitz",
    time_control: "300",
    end_time: playedAt / 1000,
    [side]: { username: "Somebody", rating: 1052, result: "resigned" },
    [side === "white" ? "black" : "white"]: { username: "Opponent", rating: 1071, result: "win" },
    pgn: `[Event "Live Chess"]\n\n${moves.map(({ san }) => san).join(" ")} 1-0`,
  });
  const older = toJson({ ...recordedGame("chesscom-031"), id: "1", playedAt: NOW - 24 * 3_600_000 });
  const rows = () => [...document.querySelectorAll("a.game-row")];
  const hint = () => screen.queryByRole("button", { name: "Missing a game?" });
  const answerWith = (answer) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) =>
        url.endsWith("/archives")
          ? new Response(JSON.stringify({ archives: [url.replace("archives", "2026/12")] }))
          : answer(),
      ),
    );
  const openFromCard = async (name) => {
    const { you, opponent } = justPlayed.players;
    const hash = encodeGame({ ...justPlayed, players: { you: { ...you, name }, opponent } });
    open(`/chesscom/${justPlayed.id}#${hash}&card=stockfish&from=card`);
    fireEvent.click(await screen.findByRole("link", { name: "Your games" }));
  };
  const outline = () => screen.queryByText("Reading your games…");
  const comeBackLater = async () => {
    vi.setSystemTime(Date.now() + 61_000);
    const asked = fetch.mock.calls.length;
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(asked));
  };

  beforeEach(() => {
    localStorage.clear();
    forgetLibrary();
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    vi.stubGlobal("Worker", SilentWorker);
  });
  afterEach(() => vi.useRealTimers());

  test("is in the list while Chess.com's is behind, with a reason for others, and once when it has caught up", async () => {
    const firstAnswer = Promise.withResolvers();
    answerWith(() => firstAnswer.promise);
    await openFromCard("Somebody");
    await vi.waitFor(() => expect(outline()).not.toBeNull());
    expect(rows()).toHaveLength(0);

    firstAnswer.resolve(new Response(JSON.stringify({ games: [older] })));
    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    expect(outline()).toBeNull();
    expect(rows()[0]).toHaveTextContent("vs Opponent (1071)");
    expect(hint()).toBeVisible();

    answerWith(() => new Response(JSON.stringify({ games: [older, toJson(justPlayed)] })));
    await comeBackLater();

    await vi.waitFor(() => expect(getLibrary().lists.chesscom.games).toHaveLength(2));
    expect(rows()).toHaveLength(2);
  });

  test("waits with the outline for Chess.com when Lichess has failed, so that the list doesn't jump once it's there", async () => {
    const firstAnswer = Promise.withResolvers();
    answerWith(() => firstAnswer.promise);
    const answer = fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => (url.includes("lichess") ? new Response("", { status: 429 }) : answer(url))),
    );
    savePlayers({ chesscom: "Third", lichess: "Third" });
    await openFromCard("Third");
    expect(await screen.findByText(/^Too many requests/)).toBeVisible();
    expect(outline()).not.toBeNull();
    expect(rows()).toHaveLength(0);

    firstAnswer.resolve(new Response(JSON.stringify({ games: [] })));

    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    expect(outline()).toBeNull();
  });

  test("is in the list when Chess.com doesn't answer, which is then the only reason given, and while it's asked again", async () => {
    answerWith(() => new Response("", { status: 503 }));
    await openFromCard("Another");

    const tryAgain = await screen.findByRole("button", { name: "Try again" });
    expect(rows()).toHaveLength(1);
    expect(hint()).toBeNull();

    answerWith(() => new Promise(() => {}));
    fireEvent.click(tryAgain);

    expect(await screen.findByText("Checking for new games…")).toHaveRole("status");
    expect(rows()).toHaveLength(1);
    expect(outline()).toBeNull();
  });
});

test.each([
  ["&version=1.10.0&why=stopped", { version: "1.10.0", why: "stopped" }],
  ["&version=somebody&why=somebody", { version: null, why: null }],
])("counts a card without Stockfish with %s, and tidies the address", (origin, expected) => {
  const game = recordedGame("lichess-193");
  open(`/lichess/${game.id}#${encodeGame(game)}&card=rules&from=card${origin}`);

  expect(sendReport).toHaveBeenCalledWith({ type: "card", hasStockfish: false, ...expected });
  expect(window.location.hash).toEqual(`#${encodeGame(game)}`);
});

test("explains a card's game at once with its answers, keeps the address short, and ignores damaged ones", async () => {
  vi.stubGlobal("Worker", SilentWorker);
  const game = recordedGame("chesscom-031");
  const engine = createRememberingEngine(recordedEngine(game));
  await analyseGame(game, engine, { onlyTheStory: true });
  const link = `/chesscom/${game.id}#${encodeGame(game)}&card=stockfish&from=card&move=26`;
  const answers = packAnswers(game, engine.answers);

  open(`${link}&answers=${answers}`);
  const pieces = document.querySelectorAll(".board .piece").length;
  expect(pieces).toEqual(game.positions[27].split(" ")[0].replace(/[^a-z]/gi, "").length);
  expect(screen.queryByRole("heading")).toBeNull();
  expect(await title("Winning twice, then lost")).toBeVisible();
  expect(window.location.hash).toEqual(`#${encodeGame(game)}`);
  cleanup();
  expect(sendReport).toHaveBeenCalledWith(expect.objectContaining({ type: "analysis", cardKind: "answered" }));

  forgetLibrary();
  sendReport.mockClear();
  open(`${link}&answers=${answers.slice(0, -9)}`);
  expect(await title("Reading your game")).toBeVisible();
  await act(() => new Promise((resolve) => setTimeout(resolve)));
  cleanup();
  expect(sendReport).toHaveBeenCalledWith(expect.objectContaining({ type: "analysis", cardKind: "unanswered" }));
});

class BlockedWorker {
  postMessage() {
    queueMicrotask(() => this.onerror(new ErrorEvent("error", { message: "blocked" })));
  }
  terminate() {}
}

test("says when the engine can't start, and counts it", async () => {
  vi.stubGlobal("Worker", BlockedWorker);

  openCarried("chesscom-031");

  expect(await title("The engine couldn’t start")).toBeVisible();
  expect(sendReport).toHaveBeenCalledWith(
    expect.objectContaining({ type: "analysis", ms: null, storyMs: null, leftMs: null }),
  );
  expect(sendReport).toHaveBeenCalledWith(expect.objectContaining({ type: "error", message: "Error: blocked" }));
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

test("offers another try when Stockfish couldn't be downloaded, and shows the board again at once", async () => {
  vi.stubGlobal("Worker", SilentWorker);
  downloadStockfish.mockRejectedValue(new DownloadError("Failed to fetch"));
  openCarried("chesscom-031");
  expect(await title("Couldn’t download Stockfish")).toBeVisible();
  expect(sendReport).toHaveBeenCalledWith(
    expect.objectContaining({ type: "error", message: "DownloadError: Failed to fetch" }),
  );
  downloadStockfish.mockReturnValue(new Promise(() => {}));

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(screen.getByRole("heading", { level: 1, name: "Reading your game" })).toBeVisible();
  await vi.waitFor(() => expect(downloadStockfish.mock.calls.length).toBeGreaterThan(2));
  expect(screen.getByRole("heading", { level: 1, name: "Reading your game" })).toBeVisible();
});

const STARTED = {
  id: "abcd1234",
  variant: "standard",
  status: "started",
  players: { white: {}, black: {} },
  moves: "",
};
const FINISHED = {
  ...STARTED,
  status: "resign",
  winner: "white",
  speed: "blitz",
  players: { white: { user: { name: "Somebody" } }, black: { user: { name: "Opponent" } } },
  moves: "e4 e5 Nf3",
};

test.each([
  ["/lichess/abcd1234?side=black", "h"],
  ["/lichess/abcd1234?side=white", "a"],
  ["/lichess/abcd1234", "a"],
  ["/chesscom/123?as=somebody&side=black", "a"],
])("while the site is asked for the game, %s has the %s-file on the left", (address, file) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 404 })),
  );
  open(address);

  const board = screen.getByRole("img", { name: "Chess board" }).closest(".board");
  expect(board.querySelector(".board__files").firstChild).toHaveTextContent(file);
});

test("downloads Stockfish while the site is asked for the game, says why it can't be read, and reads it when asked again", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => Response.json(STARTED)),
  );
  open("/lichess/abcd1234?as=somebody");
  expect(prepareStockfish).toHaveBeenCalledTimes(1);
  expect(await title("This game isn’t over yet")).toBeVisible();

  fetch.mockImplementation(async () => Response.json(FINISHED));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await title("Too short to learn from")).toBeVisible();
});

test("is never empty between getting a game and reading it", async () => {
  vi.stubGlobal("Worker", SilentWorker);
  const moves = recordedGame("lichess-113")
    .moves.map(({ san }) => san)
    .join(" ");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ ...FINISHED, moves })),
  );
  open("/lichess/abcd1234?as=somebody");
  const main = screen.getByRole("main");
  expect(main).toHaveTextContent("Getting the game from Lichess");
  const parts = [];
  new MutationObserver(() => parts.push(main.childElementCount)).observe(main, { childList: true });

  expect(await screen.findByRole("link", { name: "Open it on Lichess" })).toBeVisible();

  expect(parts).not.toEqual([]);
  expect(parts).not.toContain(0);
});
