import { fireEvent, render, screen } from "@testing-library/react";
import { encodeGame } from "@insights/handoff.js";
import { App } from "@/App.jsx";
import { DownloadError } from "@/engine/download.js";
import { downloadStockfish, prepareStockfish } from "@/engine/stockfish-files.js";
import { sendReport } from "@/usage/reports.js";
import { readBoards, readHasExtension, readPlayers } from "@/storage/saved.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { LINK_FROM_1_9_1 } from "../../../insights/tests/support/released-links.js";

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
  open(`/${game.site}/${id}?lang=en#${encodeGame(game)}`);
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

test.each([
  ["&version=1.10.0&why=stopped", { version: "1.10.0", why: "stopped" }],
  ["&version=somebody&why=somebody", { version: null, why: null }],
])("counts a card without Stockfish with %s, and tidies the address", (origin, expected) => {
  const game = recordedGame("lichess-193");
  open(`/lichess/${game.id}?lang=en#${encodeGame(game)}&card=rules&from=card${origin}`);

  expect(sendReport).toHaveBeenCalledWith({ type: "card", hasStockfish: false, ...expected });
  expect(window.location.hash).toEqual(`#${encodeGame(game)}`);
});

class BlockedWorker {
  postMessage() {
    queueMicrotask(() => this.onerror({ message: "blocked" }));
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
  open("/lichess/abcd1234?as=somebody&lang=en");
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
  open("/lichess/abcd1234?as=somebody&lang=en");
  const main = screen.getByRole("main");
  expect(main).toHaveTextContent("Getting the game from Lichess");
  const parts = [];
  new MutationObserver(() => parts.push(main.childElementCount)).observe(main, { childList: true });

  expect(await screen.findByRole("link", { name: "Open it on Lichess" })).toBeVisible();

  expect(parts).not.toEqual([]);
  expect(parts).not.toContain(0);
});
