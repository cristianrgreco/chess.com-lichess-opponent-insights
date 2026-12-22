import { fireEvent, render, screen } from "@testing-library/react";
import { encodeGame } from "@insights/handoff.js";
import { App } from "@/App.jsx";
import { sendReport } from "@/usage/reports.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

const title = (name) => screen.findByRole("heading", { level: 1, name });

function open(address) {
  window.history.replaceState(null, "", address);
  render(<App />);
}
function openCarried(id) {
  const game = recordedGame(id);
  open(`/${game.site}/${id}?lang=en#${encodeGame(game)}`);
}

afterEach(() => vi.unstubAllGlobals());

test("says when a game is too short", async () => {
  openCarried("lichess-193");

  expect(await title("Too short to learn from")).toBeVisible();
});

test("says when the engine can't start, and counts it", async () => {
  class BlockedWorker {
    postMessage() {
      queueMicrotask(() => this.onerror({ message: "blocked" }));
    }
    terminate() {}
  }
  vi.stubGlobal("Worker", BlockedWorker);

  openCarried("chesscom-031");

  expect(await title("The engine couldn’t start")).toBeVisible();
  expect(sendReport).toHaveBeenCalledWith({ type: "analysis", ms: null });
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

test("says why a game can't be read, and reads it when asked again", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => Response.json(STARTED)),
  );
  open("/lichess/abcd1234?as=somebody&lang=en");
  expect(await title("This game isn’t over yet")).toBeVisible();

  fetch.mockImplementation(async () => Response.json(FINISHED));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await title("Too short to learn from")).toBeVisible();
});
