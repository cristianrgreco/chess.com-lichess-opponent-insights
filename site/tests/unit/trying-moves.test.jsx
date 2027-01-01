import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { DOUBLE_TAP_MS } from "@/double-press.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { measureBoards, pointerOn } from "./support/on-the-board.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));

vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));

const PLAYER_WITH_WHITE = "chesscom-031";
const PLAYER_UNDER_1000 = "chesscom-012";
const STORY = "Move 14 decided it";

const heading = () => document.querySelector(".card h2").textContent;
const swing = () => document.querySelector(".card__swing")?.textContent ?? null;
const words = () => document.querySelector(".card__text p").textContent;
const board = () => document.querySelector(".board");
const position = () => screen.getByRole("group", { name: /^After |^The start/ });
const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const say = (score) => async (fen) => ({ ...(await sayItIsLosing(fen)), cp: null, mate: null, ...score });

async function open(id = PLAYER_WITH_WHITE, evaluate = sayItIsLosing) {
  const engine = { evaluate: vi.fn(evaluate), stop: vi.fn() };
  createBrowserEngine.mockReturnValue(engine);
  const { game, analysis } = await analyseRecorded(id);
  renderInEnglish(<GameView game={game} analysis={analysis} line={null} />);
  return engine;
}

async function tryMove(from, to) {
  for (const square of [from, to]) await press(new RegExp(`^${square}\\b`));
}

function holdAnswers() {
  const { promise, resolve } = Promise.withResolvers();
  const evaluate = async (fen) => {
    await promise;
    return sayItIsLosing(fen);
  };
  return { evaluate, release: () => act(async () => resolve()) };
}

test("answers a move that's played on the board, and goes back to where the page was", async () => {
  await open();
  expect(heading()).toEqual(STORY);
  expect(position()).toHaveAccessibleName("After 14.Nb5");
  expect(position()).toHaveAccessibleDescription(/Try any move/);

  await tryMove("a4", "c2");

  expect(heading()).toEqual("What if 14.Qxc2?");
  expect(swing()).toMatch(/^Your chances: \d+%/);
  expect(words()).toMatch(/^Their best answer is 14…/);
  expect(position()).toHaveAccessibleName("After 14.Qxc2");
  expect(position()).not.toHaveAccessibleDescription();
  expect(screen.getByText("Try any move")).not.toBeVisible();
  expect(countUse.mock.calls.filter(([use]) => use === "tryAnyMove")).toHaveLength(1);

  await press("Back to the game");
  expect(heading()).toEqual(STORY);
  expect(position()).toHaveAccessibleName("After 14.Nb5");
  expect(screen.getByText("Try any move")).toBeVisible();
});

test("goes on for both sides, and walks back through each move with its own answer", async () => {
  await open();
  await tryMove("a4", "a7");
  await tryMove("b8", "a7");
  await tryMove("a2", "a4");
  expect(heading()).toEqual("What if 15.a4?");

  const seen = [];
  for (let step = 0; step < 4; step++) {
    await press("Previous move");
    seen.push(heading());
  }

  expect(seen).toEqual([expect.stringMatching(/^What if 14….?Kxa7\?$/), "What if 14.Qxa7+?", STORY, "13.Qa4"]);
});

test("plays what the engine expects when that's asked for, and says it in words", async () => {
  await open();
  await tryMove("a4", "c2");
  vi.useFakeTimers();

  await press("See what follows");
  expect(position()).toHaveAccessibleName("After 14.Qxc2");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  vi.useRealTimers();

  expect(position()).toHaveAccessibleName(/^After 14…/);
  expect(heading()).toEqual("What if 14.Qxc2?");
  expect(words()).toMatch(/^The engine expects 14…/);
  expect(screen.queryByRole("button", { name: "See what follows" })).toBeNull();
});

test("goes on from a better move that the page showed, and back to it", async () => {
  await open();
  await press("Show a better move");
  await press("First move");
  await press("Next move");
  expect(position()).toHaveAccessibleName("After 14.Qxc2");
  expect(position()).toHaveAccessibleDescription(/Try any move/);

  await tryMove("f6", "e4");
  expect(heading()).toMatch(/^What if 14….?Ne4\?$/);

  await press("First move");
  expect(heading()).toEqual("14.Qxc2");
  expect(position()).toHaveAccessibleName(/^After 13…/);
});

describe("when Stockfish can't be downloaded for the answer", () => {
  test("says so, asks again about the same move, and still leads back to the game", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    let isOffline = true;
    await open(PLAYER_WITH_WHITE, (fen) =>
      isOffline ? Promise.reject(new DownloadError("Failed to fetch")) : sayItIsLosing(fen),
    );
    await tryMove("a4", "c2");
    expect(heading()).toEqual("Couldn’t download Stockfish");
    expect(screen.getByRole("button", { name: "Back to the game" })).toBeVisible();

    isOffline = false;
    await press("Try again");

    expect(heading()).toEqual("What if 14.Qxc2?");
    expect(countUse.mock.calls.filter(([use]) => use === "tryAnyMove")).toHaveLength(1);
  });
});

describe("while the answer is on its way", () => {
  const others = () =>
    Array.from(document.querySelectorAll("button:not(.square)")).filter((button) => !button.closest("[hidden]"));

  test("does what each other button says, and stays there when the answer arrives", async () => {
    const held = holdAnswers();
    await open(PLAYER_WITH_WHITE, held.evaluate);
    await tryMove("a4", "c2");
    expect(heading()).toEqual("Checking 14.Qxc2…");
    const count = others().length;
    cleanup();

    const kept = [];
    for (let i = 0; i < count; i++) {
      const { evaluate, release } = holdAnswers();
      await open(PLAYER_WITH_WHITE, evaluate);
      await tryMove("a4", "c2");
      const button = others()[i];
      const name = button.getAttribute("aria-label") ?? button.textContent;
      await act(async () => fireEvent.click(button));
      const [title, shown] = [heading(), position().getAttribute("aria-label")];

      await release();

      const isAnswered = title === "Checking 14.Qxc2…";
      expect(heading(), name).toEqual(isAnswered ? "What if 14.Qxc2?" : title);
      expect(position(), name).toHaveAccessibleName(shown);
      if (isAnswered) kept.push(name);
      cleanup();
    }

    expect(count).toBeGreaterThan(8);
    expect(kept).toEqual(["Next move", "Last move", "Show all 20"]);
  });

  test("takes another move, and shows each answer beside its own", async () => {
    const { evaluate, release } = holdAnswers();
    await open(PLAYER_WITH_WHITE, evaluate);
    await tryMove("a4", "a7");
    await tryMove("b8", "a7");
    expect(heading()).toMatch(/^Checking 14….?Kxa7…$/);

    await release();

    expect(heading()).toMatch(/^What if 14….?Kxa7\?$/);
    await press("Previous move");
    expect(heading()).toEqual("What if 14.Qxa7+?");
  });
});

test("goes back to where the page was after a second try with the same piece", async () => {
  await open();
  await tryMove("a4", "c2");
  await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));

  await tryMove("c2", "a7");
  expect(position()).toHaveAccessibleName("After 14.Qxa7+");
  await press("Back to the game");

  expect(position()).toHaveAccessibleName("After 14.Nb5");
});

test.each([
  ["a move is tried", () => tryMove("a4", "c2"), "Back to the game"],
  ["another key move shows", () => press("Previous move"), "Next move"],
  ["a better move shows", () => press("Show a better move"), /^Back to ?14/],
  ["the player looks for a better move", () => press("Try it yourself"), /^Back to ?14/],
])("keeps a note that's being written while %s", async (_, leave, back) => {
  localStorage.clear();
  await open();
  await press("No");
  const note = () => screen.getByRole("textbox");
  fireEvent.change(note(), { target: { value: "Why not Qxc2?" } });

  await leave();
  expect(screen.queryByRole("textbox")).toBeNull();
  await press(back);

  expect(note()).toHaveValue("Why not Qxc2?");
});

test("asks the engine about the position before the move only once", async () => {
  const engine = await open();
  await tryMove("a4", "c2");
  const asked = engine.evaluate.mock.calls.length;
  await press("Back to the game");

  await tryMove("a4", "a7");

  expect(engine.evaluate.mock.calls.length - asked).toBeLessThan(asked);
});

test("says when the engine would play the same move", async () => {
  await open();
  await press("First move");
  const engineChoice = "What if 1.a3?";

  await tryMove("a2", "a3");
  expect(heading()).toEqual(engineChoice);
  expect(words()).toMatch(/^That’s the engine’s choice too\. Their best answer is 1…/);

  await press("Back to the game");
  await tryMove("e2", "e4");
  expect(words()).toMatch(/^Their best answer is 1…/);
});

test("tells a screen reader which piece is picked, and lets go of it with Escape", async () => {
  await open();
  const square = screen.getByRole("button", { name: /^a4\b/ });
  expect(square).not.toHaveAttribute("aria-pressed");

  await act(async () => fireEvent.click(square));
  expect(square).toHaveAttribute("aria-pressed", "true");
  await act(async () => fireEvent.keyDown(square, { key: "Escape" }));

  expect(square).not.toHaveAttribute("aria-pressed");
  expect(document.querySelectorAll(".target")).toHaveLength(0);
});

test("goes back to the game with the keyboard on the board", async () => {
  await open();
  await tryMove("a4", "c2");
  screen.getByRole("button", { name: "Back to the game" }).focus();

  await press("Back to the game");

  expect(document.activeElement).toHaveAccessibleName(/^c2\b/);
});

test("moves between squares with the arrow keys, and steps through the game only from elsewhere", async () => {
  await open();
  const square = screen.getByRole("button", { name: /^a4\b/ });
  act(() => square.focus());

  await act(async () => fireEvent.keyDown(square, { key: "ArrowRight" }));
  expect(document.activeElement).toHaveAccessibleName(/^b4\b/);
  expect(position()).toHaveAccessibleName("After 14.Nb5");

  await act(async () => fireEvent.keyDown(document.body, { key: "ArrowRight" }));
  expect(position()).not.toHaveAccessibleName("After 14.Nb5");
});

test("shows no clocks beside a move that was never played", async () => {
  await open();
  const clocks = () => document.querySelectorAll(".player__clock").length;
  expect(clocks()).toBe(2);

  await tryMove("a4", "c2");

  expect(clocks()).toBe(0);
});

describe("pressing twice", () => {
  beforeEach(measureBoards);

  test("on the square that a piece goes to keeps the move, and later picks that piece again", async () => {
    await open();
    const mouse = pointerOn(board());
    await mouse.press("a4");
    vi.useFakeTimers();
    await mouse.press("c2");
    await mouse.press("c2");
    expect(position()).toHaveAccessibleName("After 14.Qxc2");

    await act(() => vi.advanceTimersByTimeAsync(600));
    await mouse.press("c2");
    vi.useRealTimers();

    expect(position()).toHaveAccessibleName(/^After 13…/);
    expect(document.querySelector(".square--picked")).toHaveAccessibleName("a4, queen, White");
  });

  test("on a piece puts it back", async () => {
    await open();
    const mouse = pointerOn(board());
    await mouse.press("c2");
    expect(document.querySelectorAll(".target")).not.toHaveLength(0);

    await mouse.press("c2");

    expect(document.querySelectorAll(".target")).toHaveLength(0);
    expect(heading()).toEqual(STORY);
  });
});

test("a finger has to tap a piece before it can drag it", async () => {
  measureBoards();
  await open();
  const finger = pointerOn(board(), { pointerType: "touch" });
  await finger.drag("a4", "c2");
  expect(heading()).toEqual(STORY);

  await finger.press("a4");
  await finger.drag("a4", "c2");

  expect(heading()).toEqual("What if 14.Qxc2?");
});

describe("for a player under 1000", () => {
  test("uses words instead of numbers", async () => {
    await open(PLAYER_UNDER_1000, say({ cp: 0 }));
    await press("First move");
    await tryMove("e2", "e4");

    expect(heading()).toEqual("What if 1.e4?");
    expect(swing()).toEqual("Even");
    expect(document.querySelector(".card")).not.toHaveTextContent("%");
  });

  test("says that a mate ends the game, and has nothing to play after it", async () => {
    await open(PLAYER_UNDER_1000, say({ cp: 0 }));
    await press("Last move");
    await tryMove("e8", "e8");

    expect(heading()).toEqual("What if 31.Qe8#?");
    expect(words()).toEqual("That ends the game.");
    expect(screen.queryByRole("button", { name: "See what follows" })).toBeNull();
  });
});

test("says when a move allows a mate", async () => {
  const even = say({ cp: 0 });
  const matesIn2 = say({ mate: 2 });
  await open(PLAYER_WITH_WHITE, (fen) => (fen.includes(" b ") ? matesIn2(fen) : even(fen)));

  await tryMove("a4", "c2");

  expect(words()).toMatch(/^14\.Qxc2 allows a forced mate in 2, starting with 14…/);
  expect(document.querySelector(".card__swing .bad")).toHaveTextContent("50% to 2%");
});
