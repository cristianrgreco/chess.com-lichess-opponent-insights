import { act, renderHook } from "@testing-library/react";
import { analyseGame } from "@insights/analysis.js";
import { useAnalysis } from "@/hooks/useAnalysis.js";
import { sendReport } from "@/usage/reports.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));
vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));

const GAME = recordedGame("chesscom-031");
const STORY = { phase: "explaining" };
const ENDED = { phase: "complete" };
const TIME = expect.any(Number);

let analysis;
beforeEach(() => {
  sendReport.mockClear();
  analyseGame.mockReset().mockImplementation((game, engine, { onUpdate }) => {
    const { promise, resolve, reject } = Promise.withResolvers();
    analysis = {
      showStory: () => onUpdate(STORY),
      finish: () => resolve(ENDED),
      fail: () => reject(new Error("blocked")),
    };
    return promise;
  });
});
afterEach(() => vi.restoreAllMocks());

async function start() {
  const page = renderHook(() => useAnalysis(GAME, { startsWithHook: false }));
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledOnce()));
  return page;
}
const show = (state) =>
  act(async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  });
const reports = () => sendReport.mock.calls.map(([{ type, ms, storyMs, leftMs }]) => ({ type, ms, storyMs, leftMs }));

test("counts a player who leaves before the story, and how long they stayed", async () => {
  const page = await start();

  page.unmount();

  expect(reports()).toEqual([{ type: "analysis", ms: null, storyMs: null, leftMs: TIME }]);
});

test("keeps the story's time when the tab is hidden before the end, and counts the game once", async () => {
  await start();
  act(() => analysis.showStory());

  await show("hidden");
  expect(reports()).toEqual([{ type: "analysis", ms: null, storyMs: TIME, leftMs: TIME }]);

  await show("visible");
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(2)));
  await show("hidden");
  await show("visible");
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(3)));
  await act(async () => analysis.finish());
  expect(reports()).toHaveLength(1);
});

test("doesn't count leaving once the analysis has ended", async () => {
  const page = await start();
  act(() => analysis.showStory());
  await act(async () => analysis.finish());

  page.unmount();

  expect(reports()).toEqual([{ type: "analysis", ms: TIME, storyMs: TIME, leftMs: null }]);
});

test("doesn't count leaving once the analysis has failed", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const page = await start();
  await act(async () => analysis.fail());

  page.unmount();

  expect(reports().filter(({ type }) => type === "analysis")).toEqual([
    { type: "analysis", ms: null, storyMs: null, leftMs: null },
  ]);
});
