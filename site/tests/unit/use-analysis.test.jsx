import { act, renderHook } from "@testing-library/react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { useAnalysis } from "@/hooks/useAnalysis.js";
import { stopReading } from "@/library/background-reading.js";
import { emptyLibrary, getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, readAnswers, saveAnalysis, saveAnswers } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { sendReport } from "@/usage/reports.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { askPeople } from "@/people/ask-people.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));
vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));
vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/people/ask-people.js", () => ({
  askPeople: vi.fn(() => ({ prepare: vi.fn(), guessMoves: () => new Promise(() => {}) })),
}));
vi.mock("@/storage/saved.js", async (original) => ({
  ...(await original()),
  readAnalysis: vi.fn(async () => undefined),
  readAnswers: vi.fn(async () => undefined),
  saveAnalysis: vi.fn(async () => {}),
  saveAnswers: vi.fn(async () => {}),
}));

const GAME = recordedGame("chesscom-031");
const TURN = { ply: 26, isTurn: true };
const STORY = { phase: "explaining", hook: null, moments: [TURN] };
const MORE = { ...STORY, moments: [{ ply: 24 }, TURN] };
const ENDED = { ...STORY, phase: "complete" };
const READING = { phase: "reading", read: 0, chances: [] };
const RECALLING = { phase: "recalling" };
const ANSWERS = { "10 fen": { cp: 20 } };
const TIME = expect.any(Number);

let analysis;
beforeEach(() => {
  sessionStorage.clear();
  stopReading();
  emptyLibrary();
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(async () => ANSWERS["10 fen"]), stop: vi.fn() });
  analyseGame.mockReset().mockImplementation((game, engine, { onUpdate, guessMoves }) => {
    const { promise, resolve, reject } = Promise.withResolvers();
    analysis = {
      ask: () => engine.evaluate("fen", 10),
      askMore: () => engine.evaluate("another fen", 10),
      report: onUpdate,
      guessMoves,
      showStory: () => onUpdate(STORY),
      finish: () => resolve(ENDED),
      fail: (err = new Error("blocked")) => reject(err),
    };
    return promise;
  });
});
afterEach(() => vi.restoreAllMocks());

const know = (known) => updateLibrary({ stories: new Map([[keyOf(GAME), known]]) });
const list = () => updateLibrary({ lists: { chesscom: { games: [GAME], next: null } } });
const known = () => getLibrary().stories.get(keyOf(GAME));

function open(card = {}) {
  const states = [];
  const page = renderHook(() => {
    const reading = useAnalysis(GAME, { startsWithHook: false, ...card });
    states.push(reading.analysis);
    return reading;
  });
  return { ...page, states, latest: () => states.at(-1) };
}
const isAnalysing = () => act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledOnce()));
async function start(card) {
  const page = open(card);
  await isAnalysing();
  return page;
}
const show = (state) =>
  act(async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  });
const reports = () =>
  sendReport.mock.calls.map(([{ type, ms, storyMs, leftMs, leftTo }]) => ({ type, ms, storyMs, leftMs, leftTo }));
const returns = () => sendReport.mock.calls.map(([report]) => report).filter(({ type }) => type === "return");

test("counts a player who leaves before the story, and how long they stayed", async () => {
  const page = await start();

  page.unmount();

  expect(reports()).toEqual([{ type: "analysis", ms: null, storyMs: null, leftMs: TIME, leftTo: "page" }]);
});

test("keeps the story's time when the tab is hidden before the end, and counts the game once", async () => {
  await start();
  act(() => analysis.showStory());

  await show("hidden");
  expect(reports()).toEqual([{ type: "analysis", ms: null, storyMs: TIME, leftMs: TIME, leftTo: "elsewhere" }]);

  await show("visible");
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(2)));
  await show("hidden");
  await show("visible");
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(3)));
  await act(async () => analysis.finish());
  expect(reports().filter(({ type }) => type === "analysis")).toHaveLength(1);
  expect(returns()).toHaveLength(1);
});

test.each([
  ["before the story", () => {}, null],
  ["after the story", () => analysis.showStory(), 2000],
])("says that a player who left %s came back, and how long they were away", async (_, read, storyMs) => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
  const passed = vi.spyOn(performance, "now").mockReturnValue(0);
  await start({ cardKind: "unanswered" });
  passed.mockReturnValue(2345);
  act(read);
  passed.mockReturnValue(6789);

  await show("hidden");
  expect(returns()).toEqual([]);
  clock.mockReturnValue(1_045_678);
  await show("visible");

  expect(returns()).toEqual([
    expect.objectContaining({ awayMs: 45_000, leftMs: 6000, storyMs, cardKind: "unanswered" }),
  ]);
});

test("takes a page that loads again and again for a player who came back once, and not for another analysis", async () => {
  let page = await start({ cardKind: "unanswered" });
  for (let load = 0; load < 2; load++) {
    await show("hidden");
    page.unmount();
    emptyLibrary();
    analyseGame.mockClear();
    await show("visible");
    page = await start();
  }
  await act(async () => analysis.finish());

  expect(sendReport.mock.calls.map(([{ type, cardKind }]) => [type, cardKind])).toEqual([
    ["analysis", "unanswered"],
    ["return", "unanswered"],
  ]);
});

test("says that a player came back to a game that has been read to the end meanwhile", async () => {
  const page = await start();
  await show("hidden");
  page.unmount();
  know(ENDED);

  await show("visible");
  open();

  expect(returns()).toHaveLength(1);
});

test("doesn't take another game, or another page of ours, for a player who came back", async () => {
  const page = await start();
  page.unmount();
  analyseGame.mockClear();
  await start();
  expect(returns()).toEqual([]);

  await show("hidden");
  sessionStorage.setItem("left", sessionStorage.getItem("left").replace(GAME.id, "another"));
  await show("visible");
  expect(returns()).toEqual([]);
});

test("doesn't say that a player came back who left once the analysis had ended", async () => {
  await start();
  await act(async () => analysis.finish());

  await show("hidden");
  await show("visible");

  expect(returns()).toEqual([]);
});

test("says whether the card's link brought answers, however the analysis ends", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const cardKinds = () =>
    sendReport.mock.calls.filter(([{ type }]) => type === "analysis").map(([{ cardKind }]) => cardKind);
  await start({ cardKind: "answered" });
  await act(async () => analysis.finish());
  expect(cardKinds()).toEqual(["answered"]);

  emptyLibrary();
  analyseGame.mockClear();
  await start({ cardKind: "unanswered" });
  await act(async () => analysis.fail());
  expect(cardKinds()).toEqual(["answered", "unanswered"]);
});

test("doesn't count leaving once the analysis has ended", async () => {
  const page = await start();
  act(() => analysis.showStory());
  await act(async () => analysis.finish());

  page.unmount();

  expect(reports()).toEqual([{ type: "analysis", ms: TIME, storyMs: TIME, leftMs: null, leftTo: null }]);
});

test("doesn't count leaving once the analysis has failed", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const page = await start();
  await act(async () => analysis.fail());

  page.unmount();

  expect(reports().filter(({ type }) => type === "analysis")).toEqual([
    { type: "analysis", ms: null, storyMs: null, leftMs: null, leftTo: null },
  ]);
});

test("counts a game once when the player tries again after a failure", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const { result } = await start();
  await act(async () => analysis.fail(new DownloadError("dropped")));

  act(() => result.current.tryAgain());
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(2)));
  await act(async () => analysis.finish());

  expect(reports().filter(({ type }) => type === "analysis")).toHaveLength(1);
});

test.each([
  ["the engine can't start", new Error("blocked"), { phase: "failed", problem: "engine" }, [["problem_engine"]]],
  ["Stockfish can't be downloaded", new DownloadError("dropped"), { phase: "failed", problem: "download" }, []],
])("says that %s, and counts only the browsers that can't run it", async (_, err, expected, counted) => {
  vi.spyOn(console, "error").mockReturnValue();
  const { latest } = await start();

  await act(async () => analysis.fail(err));

  expect(latest()).toEqual(expected);
  expect(countUse.mock.calls).toEqual(counted);
});

describe("a game that was read before", () => {
  test("is shown from the first frame when the library has its story, then goes on with the rest", async () => {
    know(STORY);
    const { states, latest } = await start();
    act(() => analysis.report({ phase: "reading", read: 5, chances: [] }));
    expect(states.every((state) => state === STORY)).toBe(true);

    await act(async () => analysis.finish());

    expect(latest()).toEqual(ENDED);
    expect(reports()).toEqual([]);
  });

  test("is shown from the first frame when all of it is known, without Stockfish", () => {
    know(ENDED);

    expect(open().states).toEqual([ENDED]);
    expect(createBrowserEngine).not.toHaveBeenCalled();
  });

  test("is looked for in the browser before the page says that it's reading", async () => {
    readAnalysis.mockResolvedValueOnce(ENDED);
    const { states } = open();

    await act(async () => {});

    expect(states).toEqual([RECALLING, ENDED]);
    expect(known()).toEqual(ENDED);
    expect(analyseGame).not.toHaveBeenCalled();
  });

  test("keeps all of its key moves while they are explained again, and shows the next one", async () => {
    const evenMore = { ...STORY, moments: [{ ply: 20 }, ...MORE.moments] };
    know(MORE);
    const { states, latest } = await start();

    act(() => analysis.showStory());
    act(() => analysis.report({ ...STORY, moments: [{ ply: 20 }, TURN] }));
    expect(states.every((state) => state === MORE)).toBe(true);
    act(() => analysis.report(evenMore));

    expect(latest()).toBe(evenMore);
  });

  test.each([
    ["the engine fails", new Error("blocked"), "engine"],
    ["Stockfish can't be downloaded", new DownloadError("Failed to fetch"), "download"],
  ])("keeps its story when %s, without saying that everything is explained", async (_, err, problem) => {
    vi.spyOn(console, "error").mockReturnValue();
    know(STORY);
    const { latest } = await start();

    await act(async () => analysis.fail(err));

    expect(latest()).toEqual({ ...STORY, phase: "interrupted", problem });
  });

  test("keeps its story on the page when the player tries the download again", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    know(STORY);
    const { states, latest, result } = await start();
    await act(async () => analysis.fail(new DownloadError("Failed to fetch")));

    act(() => result.current.tryAgain());
    expect(latest()).toMatchObject(STORY);
    await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(2)));
    await act(async () => analysis.finish());

    expect(latest()).toEqual(ENDED);
    expect(states.every(({ moments }) => moments.length > 0)).toBe(true);
  });
});

test("compares a game's mistakes with players at the same level, and not an example's", async () => {
  const page = await start();
  expect(analysis.guessMoves).toEqual(expect.any(Function));
  page.unmount();

  analyseGame.mockClear();
  await start({ isExample: true });
  expect(analysis.guessMoves).toBeNull();
});

test("gets what the players' moves need while Stockfish still looks for the story, but not before Stockfish itself", async () => {
  await start();
  const { prepare } = askPeople.mock.results.at(-1).value;
  act(() => analysis.report({ ...READING, read: 5 }));
  expect(prepare).not.toHaveBeenCalled();

  act(() => analysis.report({ ...READING, read: 40, step: "check" }));

  expect(prepare).toHaveBeenCalled();
});

test("stops and saves nothing more when the player leaves while the players' moves are on their way", async () => {
  const page = await start();
  act(() => analysis.showStory());
  const guesses = analysis.guessMoves(["fen"]);
  page.unmount();
  saveAnalysis.mockClear();
  saveAnswers.mockClear();

  await expect(guesses).rejects.toMatchObject({ name: "AbortError" });
  await expect(analysis.guessMoves(["fen"])).rejects.toMatchObject({ name: "AbortError" });
  analysis.report(MORE);
  await act(async () => analysis.finish());

  expect(saveAnalysis).not.toHaveBeenCalled();
  expect(saveAnswers).not.toHaveBeenCalled();
});

test("says that it's reading a listed game from the first frame, because the library would know its story", async () => {
  list();

  expect((await start()).states[0]).toEqual(READING);
});

test("says that it's reading a game once the browser doesn't have it", async () => {
  expect((await start()).states).toEqual([RECALLING, READING]);
});

describe("a card's link", () => {
  const ON_CARD = { ply: 24, isOnCard: true };
  const HOOK = { kind: "missedPiece", ply: 24 };

  test.each([
    ["the story has the card's move", { focus: TURN.ply }, STORY],
    ["the card's move was explained before", { startsWithHook: true }, { ...STORY, hook: HOOK, moments: [ON_CARD] }],
    ["the card was about the whole game", { startsWithHook: true }, STORY],
  ])("shows a known story at once when %s", async (_, card, story) => {
    know(story);

    expect((await start(card)).states[0]).toBe(story);
  });

  test.each([
    ["names", { focus: 24 }, ENDED],
    ["was about", { startsWithHook: true }, { ...ENDED, hook: HOOK }],
  ])("reads the move that it %s first, rather than open on another one", async (_, card, whole) => {
    know(whole);
    const { states } = await start(card);

    expect(states).toEqual([RECALLING, READING]);
    expect(analyseGame).toHaveBeenCalledWith(GAME, expect.anything(), expect.objectContaining(card));
  });

  test.each([
    ["the whole analysis", ENDED, ENDED],
    ["the story", MORE, { ...MORE, phase: "interrupted", problem: "download" }],
  ])("shows %s that's kept when its own move can't be read", async (_, story, expected) => {
    vi.spyOn(console, "error").mockReturnValue();
    know(story);
    const { latest } = await start({ focus: 30 });
    expect(latest()).toEqual(READING);

    await act(async () => analysis.fail(new DownloadError("Failed to fetch")));

    expect(latest()).toEqual(expected);
  });
});

describe("the answers in a card's link", () => {
  const FROM_CARD = { cardAnswers: ANSWERS, focus: TURN.ply };
  const HALF_READ = { ...READING, read: 5 };

  test("bring up the story without saying that it's being read, and are used instead of the engine", async () => {
    list();
    const { states } = await start(FROM_CARD);
    act(() => analysis.report(HALF_READ));
    await analysis.ask();
    expect(states).toEqual([RECALLING]);

    act(() => analysis.showStory());

    expect(states).toEqual([RECALLING, STORY]);
    expect(createBrowserEngine.mock.results[0].value.evaluate).not.toHaveBeenCalled();
    expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(GAME, ANSWERS);
  });

  test("give way to the usual progress as soon as the engine is needed before the story", async () => {
    const { states, latest } = await start(FROM_CARD);
    act(() => analysis.report(HALF_READ));

    await act(async () => analysis.askMore());
    expect(states).toEqual([RECALLING, HALF_READ]);
    act(() => analysis.report({ ...HALF_READ, read: 6 }));

    expect(latest()).toEqual({ ...HALF_READ, read: 6 });
  });

  test("fill in for those that an earlier visit didn't get to, and never replace them", async () => {
    readAnswers.mockResolvedValueOnce({ "10 other fen": { cp: 70 }, "10 fen": { cp: 30 } });
    await start({ cardAnswers: { ...ANSWERS, "20 fen": { cp: 25 } } });

    expect(analyseGame.mock.lastCall[1].answers).toEqual({
      "10 fen": { cp: 30 },
      "10 other fen": { cp: 70 },
      "20 fen": { cp: 25 },
    });
  });

  test("don't stop the visit from being counted", async () => {
    await start(FROM_CARD);
    act(() => analysis.showStory());
    await act(async () => analysis.finish());

    expect(reports()).toEqual([{ type: "analysis", ms: TIME, storyMs: TIME, leftMs: null, leftTo: null }]);
  });
});

describe("leaving a game", () => {
  test("keeps its story as soon as there is one, for the list", async () => {
    await start();
    await analysis.ask();
    act(() => analysis.showStory());

    expect(known()).toBe(STORY);
    expect(saveAnalysis).toHaveBeenCalledExactlyOnceWith(GAME, STORY);
    expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(GAME, ANSWERS);
  });

  test("keeps the moves explained since the story", async () => {
    const page = await start();
    act(() => analysis.showStory());
    act(() => analysis.report(MORE));

    page.unmount();

    expect(known()).toBe(MORE);
    expect(saveAnalysis).toHaveBeenLastCalledWith(GAME, MORE);
  });

  test.each([
    ["a story with more key moves", {}, MORE],
    ["the whole analysis", { focus: 24 }, ENDED],
  ])("doesn't put less in the place of %s", async (_, card, kept) => {
    know(kept);
    const page = await start(card);
    act(() => analysis.showStory());

    page.unmount();

    expect(known()).toBe(kept);
    expect(saveAnalysis).not.toHaveBeenCalled();
  });

  test("before its story keeps only the engine's answers", async () => {
    const page = await start();
    await analysis.ask();

    page.unmount();

    expect(known()).toBeUndefined();
    expect(saveAnalysis).not.toHaveBeenCalled();
    expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(GAME, ANSWERS);
  });

  test("goes on from those answers later, and counts the game only the first time", async () => {
    readAnswers.mockResolvedValueOnce(ANSWERS);
    const page = await start();
    expect(analyseGame.mock.lastCall[1].answers).toEqual(ANSWERS);
    act(() => analysis.showStory());
    await act(async () => analysis.finish());

    page.unmount();

    expect(saveAnalysis).toHaveBeenLastCalledWith(GAME, ENDED);
    expect(reports()).toEqual([]);
  });
});
