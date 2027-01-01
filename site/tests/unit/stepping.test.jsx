import { act, fireEvent, renderHook, screen, within } from "@testing-library/react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { useSettled } from "@/hooks/useSettled.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { analyseRecorded, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn(), reportError: vi.fn() }));

const PLAYER = "chesscom-031";
const MISSED_A_PAWN = 20;
const ANSWERED_WELL = 16;
const heading = () => document.querySelector(".card h2").textContent;
const words = () => document.querySelector(".card__text").textContent;
const buttons = () =>
  within(document.querySelector(".card"))
    .getAllByRole("button")
    .map((button) => button.textContent);
const stepTo = (ply) =>
  act(async () =>
    fireEvent.change(screen.getByRole("slider", { name: "Your chances" }), { target: { value: ply + 1 } }),
  );

async function open(id, { leaveOut = () => false, evaluate } = {}) {
  const { game, analysis } = await analyseRecorded(id);
  const recorded = recordedEngine(game);
  const engine = {
    evaluate: vi.fn(evaluate ?? ((fen, nodes) => recorded.evaluate(fen, nodes).catch(() => sayItIsLosing(fen)))),
    stop: vi.fn(),
  };
  createBrowserEngine.mockReturnValue(engine);
  const moments = analysis.moments.filter((moment) => !leaveOut(moment));
  renderInEnglish(<GameView game={game} analysis={{ ...analysis, moments }} line={null} />);
  return { game, analysis, engine };
}

const withoutThePawn = { leaveOut: ({ ply }) => ply === MISSED_A_PAWN };

test("names an ordinary move without judging it", async () => {
  await open(PLAYER);

  await stepTo(0);

  expect(heading()).toMatch(/^1\./);
  expect(heading()).not.toMatch(/was/);
  expect(words()).toBe(heading());
  expect(buttons()).toEqual(["Back to 14.Nb5"]);
});

test("says why a slip that isn't a key move was one, and shows the better move without asking for it", async () => {
  await open(PLAYER, withoutThePawn);

  await stepTo(MISSED_A_PAWN);

  expect(heading()).toBe("11.Re1 was a slip");
  expect(words()).toMatch(/wins a pawn/);
  expect(buttons()).toEqual(["Show a better move", "Back to 14.Nb5"]);
});

test("has the next two moves explained before the player gets there", async () => {
  const { game, engine } = await open(PLAYER, withoutThePawn);

  await stepTo(MISSED_A_PAWN - 2);

  expect(engine.evaluate.mock.calls.map(([fen]) => fen)).toContain(game.positions[MISSED_A_PAWN]);
});

test("offers to try again when Stockfish can't be downloaded for a move", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  let isOffline = true;
  await open(PLAYER, {
    ...withoutThePawn,
    evaluate: async (fen) => {
      if (isOffline) throw new DownloadError("Failed to fetch");
      return sayItIsLosing(fen);
    },
  });
  await stepTo(MISSED_A_PAWN);
  expect(heading()).toMatch(/Couldn’t download Stockfish/);

  isOffline = false;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));

  expect(heading()).toMatch(/^11\.Re1/);
});

test("talks about the opponent's move when the player steps onto it, and not about the answer that follows", async () => {
  await open("chesscom-053");

  await stepTo(ANSWERED_WELL);

  expect(heading()).toBe("Their 9.Qf3 was a slip");
  expect(words()).toMatch(/Your best answer was 9…\u2060Bxc3/);
});

describe("a tip", () => {
  const settle = (ms) => act(() => vi.advanceTimersByTime(ms));
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const start = (value) =>
    renderHook(({ value, language }) => useSettled(value, language), { initialProps: { value, language: "en" } });

  test("can get longer while the player can't have read it yet, and then stays", () => {
    const { result, rerender } = start(null);
    settle(10_000);
    rerender({ value: "Look twice.", language: "en" });
    settle(2000);
    rerender({ value: "Look twice. Few avoid this.", language: "en" });
    expect(result.current).toBe("Look twice. Few avoid this.");

    settle(2000);
    rerender({ value: "Something else.", language: "en" });

    expect(result.current).toBe("Look twice. Few avoid this.");
  });

  test("still changes with the language", () => {
    const { result, rerender } = start("Look twice.");
    settle(5000);

    rerender({ value: "Посмотрите дважды.", language: "ru" });

    expect(result.current).toBe("Посмотрите дважды.");
  });
});
