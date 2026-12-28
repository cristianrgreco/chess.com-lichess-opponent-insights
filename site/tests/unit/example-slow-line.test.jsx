import { act, render, screen } from "@testing-library/react";
import { App } from "@/App.jsx";
import { download } from "@/engine/download.js";
import { readExampleAnswers } from "@/library/example-answers.js";
import { emptyLibrary } from "@/library/store.js";
import EXAMPLES from "@/pages/examples.json";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));
vi.mock("@/library/example-answers.js", () => ({ readExampleAnswers: vi.fn() }));

beforeEach(() => {
  emptyLibrary();
  download.set({ share: null, isReady: false });
});
afterEach(() => vi.unstubAllGlobals());

test("shows the board while an example's answers download on a slow line, and says nothing of Stockfish", async () => {
  const answers = Promise.withResolvers();
  readExampleAnswers.mockReturnValue(answers.promise);
  vi.stubGlobal("Worker", vi.fn());
  const [example] = EXAMPLES;
  window.history.replaceState(null, "", example.address.replace("#", "?lang=en#"));

  render(<App />);
  expect(await screen.findByRole("heading", { level: 1, name: "Reading your game" })).toBeVisible();

  act(() => download.set({ share: 0.5, isReady: false }));
  expect(screen.getByText(/^Move 1 of/)).toBeVisible();
  expect(screen.queryByText("Downloading Stockfish")).toBeNull();

  const { readExampleAnswers: readForReal } = await vi.importActual("@/library/example-answers.js");
  const known = await readForReal({ id: example.address.match(/[a-z]+-\d{3}/)[0] });
  await act(async () => answers.resolve(known));
  expect(await screen.findByRole("heading", { level: 1, name: example.headline.en })).toBeVisible();
});

test("says that Stockfish downloads for an example whose answers didn't arrive", async () => {
  readExampleAnswers.mockResolvedValue(undefined);
  vi.stubGlobal(
    "Worker",
    class {
      postMessage() {}
      terminate() {}
    },
  );
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  const [example] = EXAMPLES;
  window.history.replaceState(null, "", example.address.replace("#", "?lang=en#"));

  render(<App />);
  await screen.findByRole("heading", { level: 1, name: "Reading your game" });
  act(() => download.set({ share: 0.5, isReady: false }));

  expect(await screen.findByText("Downloading Stockfish")).toBeVisible();
});
