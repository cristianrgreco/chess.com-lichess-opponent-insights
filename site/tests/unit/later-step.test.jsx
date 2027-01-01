import { act, fireEvent, screen, within } from "@testing-library/react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));

const LOSING = -516;
const card = () => document.querySelector(".card");
const heading = () => card().querySelector("h2");
const press = (name) => act(async () => fireEvent.click(within(card()).getByRole("button", { name })));
const wait = () => act(() => vi.advanceTimersByTimeAsync(1500));

async function play(from, to) {
  for (const square of [from, to]) {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${square}\\b`) })));
  }
  await wait();
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const openReplay = async ({ game, analysis }) => {
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  await wait();
};
const openGame = async ({ game, analysis }) => {
  renderInEnglish(<GameView game={game} analysis={analysis} line={null} />);
  await press("Try it yourself");
};

test.each([
  ["the replay page", openReplay],
  ["a game's page", openGame],
])("shows the better move at the step where the player is, on %s", async (_, open) => {
  const evaluate = async (fen) => ({ ...(await sayItIsLosing(fen)), cp: LOSING });
  createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
  await open(await analyseRecorded("lichess-204"));
  await play("f3", "e5");
  expect(heading()).toHaveTextContent("Nxe5 works");
  await press("Find move 2 of 3");
  await play("d5", "d6");
  expect(heading()).toHaveTextContent("d6 is good, but there’s better");

  await press("Show a better move");

  expect(heading()).toHaveTextContent("10.Bb5+ is better");
  expect(card().querySelector("p").textContent).toMatch(/^The engine’s line: 10\.Bb5\+ .* and 10\.d6 gives you 87%\.$/);
});
