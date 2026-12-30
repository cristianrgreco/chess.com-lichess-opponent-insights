import { act, fireEvent, screen } from "@testing-library/react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));

const button = () => screen.queryByRole("button", { name: "Play this position" });
const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

async function solve({ isListed = true, result = "lost" } = {}) {
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(sayItIsLosing), stop: vi.fn() });
  const { game: recorded, analysis } = await analyseRecorded("chesscom-031");
  const game = { ...recorded, result };
  useLibrary.mockReturnValue({ games: isListed ? [game] : [], storyOf: () => analysis });
  renderInEnglish(<GameView game={game} analysis={analysis} line={null} onTryAgain={vi.fn()} />);
  await press("Try it yourself");
  expect(button()).toBeNull();
  const { bestUci } = analysis.moments.find(({ isTurn }) => isTurn).reason;
  for (const square of [bestUci.slice(0, 2), bestUci.slice(2, 4)]) await press(new RegExp(`^${square}\\b`));
}

beforeEach(() => window.history.replaceState(null, "", "/chesscom/1"));

test("goes from a solved mistake to playing that position, at once", async () => {
  await solve();
  fireEvent.click(button());

  const { pathname, searchParams } = new URL(window.location.href);
  expect(pathname).toEqual("/practice");
  expect(searchParams.get("position")).toMatch(/^chesscom\/.+\/white\/26$/);
  expect(searchParams.get("play")).toEqual("1");
});

test.each([
  ["isn't one of the player's own", { isListed: false }],
  ["was won all the same", { result: "won" }],
])("isn't offered for a game that %s", async (_, change) => {
  await solve(change);
  expect(button()).toBeNull();
});
