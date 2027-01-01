import { act, fireEvent, screen } from "@testing-library/react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn(), reportError: vi.fn() }));

const PLAYER = "chesscom-031";
const WON_BY_A_BEST_MOVE = "chesscom-053";
const SLIP = 20;
const ORDINARY = 0;
const SEEN = ["seeBestMove", "seeSlip", "readSlip", "seeLevel"];

afterEach(() => vi.useRealTimers());

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const counted = () => countUse.mock.calls.flat().filter((name) => SEEN.includes(name));
const stepTo = (ply) =>
  act(async () =>
    fireEvent.change(screen.getByRole("slider", { name: "Your chances" }), { target: { value: ply + 1 } }),
  );

async function open(id, { evaluate, changeMoment = (moment) => moment, leaveOut = [] } = {}) {
  const { game, analysis } = await analyseRecorded(id);
  const recorded = recordedEngine(game);
  const known = (fen, nodes) => recorded.evaluate(fen, nodes).catch(() => sayItIsLosing(fen));
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(evaluate ?? known), stop: vi.fn() });
  const moments = analysis.moments.filter(({ ply }) => !leaveOut.includes(ply)).map(changeMoment);
  vi.useFakeTimers();
  const told = { ...analysis, moments };
  const { rerender } = renderInEnglish(<GameView game={game} analysis={told} line={null} />);
  return (changes) => {
    const later = { ...told, moments: moments.map((moment) => ({ ...moment, ...changes })) };
    return act(async () => rerender(<GameView game={game} analysis={later} line={null} />));
  };
}

test("a slip counts as read only once its reason is there", async () => {
  await open(PLAYER, { leaveOut: [SLIP], evaluate: () => new Promise(() => {}) });
  await stepTo(SLIP);
  await wait(5000);

  expect(counted()).toEqual(["seeSlip"]);
});

test("a slip and its reason count once, however often the player comes back to them", async () => {
  await open(PLAYER, { leaveOut: [SLIP] });
  for (const ply of [SLIP, ORDINARY, SLIP]) {
    await stepTo(ply);
    await wait(1000);
  }

  expect(counted()).toEqual(["seeSlip", "readSlip"]);
});

test("a move that's only passed on the way isn't seen", async () => {
  await open(PLAYER, { leaveOut: [SLIP] });
  await stepTo(SLIP);
  await wait(900);
  await stepTo(ORDINARY);
  await wait(1000);

  expect(counted()).toEqual([]);
});

test("a best move that the page opens on is seen, and not again after another move", async () => {
  await open(WON_BY_A_BEST_MOVE);
  await wait(1000);
  expect(counted()).toEqual(["seeBestMove"]);

  await stepTo(ORDINARY);
  await wait(1000);
  expect(counted()).toEqual(["seeBestMove"]);
});

test("how few avoid a mistake is seen with “Next time”, or at the key move that says it", async () => {
  await open(PLAYER, { changeMoment: (moment) => ({ ...moment, avoiding: 2 }) });
  await wait(1000);
  expect(document.querySelector(".advice")).toHaveTextContent(/Only 2 in 10/);
  expect(counted()).toEqual(["seeLevel"]);
  countUse.mockClear();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: /^11\.Re1/ })));
  await wait(1000);
  expect(counted()).toEqual(["seeLevel"]);
});

test("nothing is counted about players at the same level when nothing is said", async () => {
  await open(PLAYER);
  await wait(1000);

  expect(counted()).toEqual([]);
});

test("nothing counts as seen behind something else that the player has opened", async () => {
  await open(WON_BY_A_BEST_MOVE);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Show why it works" })));
  await wait(1000);

  expect(counted()).toEqual([]);
});

test("how few avoid a mistake isn't seen when it came too late to be said", async () => {
  const change = await open(PLAYER);
  await wait(4000);
  await change({ avoiding: 2 });
  await wait(1000);

  expect(document.querySelector(".advice")).not.toHaveTextContent(/Only 2 in 10/);
  expect(counted()).toEqual([]);
});
