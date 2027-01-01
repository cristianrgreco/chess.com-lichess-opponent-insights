import { act, fireEvent, screen, within } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { RESULTS, practisedKeyOf } from "@/library/practice.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { readPractised } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { putEverythingOnScreen } from "./support/everything-on-screen.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/engine/browser-engine.js", () => ({
  createBrowserEngine: vi.fn(() => ({ evaluate: vi.fn(), stop: vi.fn() })),
}));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));
vi.mock("@/storage/saved.js", async (original) => ({ ...(await original()), readPractised: vi.fn() }));

beforeEach(putEverythingOnScreen);
afterEach(() => vi.unstubAllGlobals());

const NOW = Date.UTC(2026, 11, 20, 12);
const DAY = 86_400_000;

async function openAfterReplaying({ phase = "complete", ...changes } = {}) {
  const { game: recorded, analysis } = await analyseRecorded("chesscom-031");
  const game = { ...recorded, playedAt: NOW };
  const earlier = { ...recorded, id: "earlier", playedAt: NOW - 16 * DAY };
  const turn = analysis.moments.find(({ isTurn }) => isTurn);
  const told = { ...analysis, ...changes, phase };
  useLibrary.mockReturnValue({
    games: [game, earlier],
    players: [[game.site, game.players.you.name]],
    storyOf: ({ id }) => (id === "earlier" ? analysis : told),
    beingRead: new Set(),
  });
  readPractised.mockReturnValue({
    [practisedKeyOf(earlier, turn.ply)]: { result: RESULTS.later, at: NOW - 9 * DAY },
  });
  renderInEnglish(<GameView game={game} analysis={told} line={null} />);
}
const section = () => document.querySelector(".since-replayed");

test("says that the player replayed the same mistake before, and leads to that game", async () => {
  await openAfterReplaying();

  expect(section()).toHaveTextContent(
    /^Not the first time.* on (4 December|December 4), and have replayed that mistake since\.See (4 Dec|Dec 4)$/,
  );
  const link = within(section()).getByRole("link", { name: /^See/ });
  expect(link).toHaveAttribute("href", expect.stringMatching(/^\/chesscom\/earlier#/));
  fireEvent.click(link);
  expect(countUse).toHaveBeenCalledWith("openRepeated");
});

test("counts as seen once, however often the player steps away and back", async () => {
  await openAfterReplaying();
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  for (let i = 0; i < 2; i++) {
    await press("Previous move");
    expect(section()).toBeNull();
    await press("Next move");
    expect(section()).toBeVisible();
  }

  expect(countUse.mock.calls.filter(([name]) => name === "seeRepeated")).toHaveLength(1);
});

test("waits until every move has been looked at", async () => {
  await openAfterReplaying({ phase: "explaining" });

  expect(section()).toBeNull();
  expect(screen.getByRole("heading", { name: "Next time" })).toBeVisible();
});
