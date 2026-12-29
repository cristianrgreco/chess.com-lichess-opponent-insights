import { act, fireEvent, screen, within } from "@testing-library/react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { PracticeLink } from "@/components/PracticeLink.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { readAgain } from "@/library/background-reading.js";
import { dayOf } from "@/library/practice.js";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { prefersStillness } from "@/motion.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/motion.js", () => ({ prefersStillness: vi.fn(() => false) }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));

vi.mock("@/library/background-reading.js", async (original) => ({ ...(await original()), readAgain: vi.fn() }));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  createBrowserEngine.mockReturnValue({ evaluate: sayItIsLosing, stop: vi.fn() });
});

test("offers another try, beside the next position, when Stockfish can't be downloaded for what comes next", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const evaluate = vi.fn(sayItIsLosing);
  createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, engineProblem: null });
  renderInEnglish(<PracticePage />);
  const heading = () => document.querySelector(".card h2");
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  await screen.findByRole("button", { name: /^a4\b/ });
  await press(/^a4\b/);
  await press(/^c2\b/);
  expect(screen.getByRole("heading", { name: "Next time" }).closest(".card")).not.toBeNull();
  evaluate.mockRejectedValueOnce(new DownloadError("Failed to fetch"));

  await press(/^See what follows/);
  expect(heading()).toHaveTextContent("Couldn’t download Stockfish");
  expect(screen.getByRole("button", { name: "See how you did" })).toBeVisible();
  await press("Try again");

  expect(heading()).toHaveTextContent("14.Qxc2");
});

describe("after a good move that isn't the best", () => {
  const SLIGHTLY_LOSING = -170;
  const heading = () => document.querySelector(".card h2");
  const button = (name) => within(document.querySelector(".card")).getByRole("button", { name });
  const press = (name) => act(async () => fireEvent.click(button(name)));

  beforeEach(async () => {
    const evaluate = async (fen) => ({ ...(await sayItIsLosing(fen)), cp: SLIGHTLY_LOSING });
    createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
    const { game, analysis } = await analyseRecorded("chesscom-034");
    useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, engineProblem: null });
    renderInEnglish(<PracticePage />);
    for (const square of [/^f3\b/, /^d2\b/]) {
      const found = await screen.findByRole("button", { name: square });
      await act(async () => fireEvent.click(found));
    }
    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
  });

  test("plays the better one, and goes back to the player's own", async () => {
    await press("Show a better move");
    expect(heading()).toHaveTextContent("21.Rb7");
    expect(document.querySelector(".card")).toHaveTextContent("That gives you 73%, and 21.Nd2 gives you 65%.");

    await press(/^Back to/);
    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
  });

  test("still offers it once the player has seen what comes next", async () => {
    await press(/^See what follows/);
    expect(heading()).toHaveTextContent("After 21.Nd2");

    await press("Show a better move");
    expect(heading()).toHaveTextContent("21.Rb7");
  });

  test("keeps the keyboard on the card when the pressed button goes away", async () => {
    for (const name of [/^See what follows/, "Show a better move", /^Back to/]) {
      button(name).focus();
      await press(name);
      expect(heading(), String(name)).toHaveFocus();
    }
  });

  test("stops on the better move when the player prefers less motion, and lets them step on", async () => {
    prefersStillness.mockReturnValue(true);
    const marked = () => Array.from(document.querySelectorAll(".board [class*=good]")).length;

    await press("Show a better move");
    const next = screen.getByRole("button", { name: "Next move" });
    expect(screen.getByRole("button", { name: "Previous move" })).toHaveAttribute("aria-disabled", "false");
    expect(next).toHaveAttribute("aria-disabled", "false");
    expect(marked()).toBeGreaterThan(0);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Last move" })));
    expect(next).toHaveAttribute("aria-disabled", "true");
    prefersStillness.mockReturnValue(false);
  });
});

test("replays every mistake when the address has one that it doesn't know", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, engineProblem: null });
  window.history.replaceState(null, "", "/practice?pattern=nonsense");
  renderInEnglish(<PracticePage />);
  window.history.replaceState(null, "", "/");

  expect(document.querySelector(".board")).not.toBeNull();
});

test("says whose turn it is on the board, until the answer is on it", async () => {
  vi.useFakeTimers();
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, engineProblem: null });
  renderInEnglish(<PracticePage />);
  await act(async () => vi.advanceTimersByTimeAsync(600));
  const prompt = () => document.querySelector(".board__prompt");
  expect(prompt()).toHaveTextContent("White to play");

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Show me" })));

  expect(prompt()).toBeNull();
  vi.useRealTimers();
});

test("takes the focus to each next part, and to the page when there's nothing left", async () => {
  const recorded = await Promise.all(["chesscom-031", "chesscom-014"].map((id) => analyseRecorded(id)));
  const storyOf = ({ id }) => recorded.find(({ game }) => game.id === id).analysis;
  const games = recorded.map(({ game }) => game);
  useLibrary.mockReturnValue({ games, storyOf, read: 2, readable: 2, engineProblem: null });
  renderInEnglish(
    <main>
      <PracticePage />
    </main>,
  );
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  expect(document.body).toHaveFocus();

  await press("Skip");
  expect(document.querySelector(".card h2")).toHaveFocus();
  await press("Skip");
  expect(screen.getByRole("heading", { name: "You found 0 of 2" })).toHaveFocus();
  screen.getByRole("button", { name: "Replay more" }).focus();
  await press("Replay more");
  expect(screen.getByRole("main")).toHaveFocus();
});

test("has nothing to replay without lost games", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-037", { onlyTheStory: true });
  expect(game.result).toEqual("won");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, isChecking: false });

  renderInEnglish(<PracticePage />);

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Nothing to replay yet");
  expect(screen.getByRole("link", { name: "All your games" })).toHaveAttribute("href", "/games");
});

describe("when Stockfish couldn't read the games", () => {
  const open = (engineProblem) => {
    useLibrary.mockReturnValue({ games: [], storyOf: () => undefined, read: 0, readable: 1, engineProblem });
    renderInEnglish(<PracticePage />);
    return screen.getByRole("heading", { level: 1 });
  };

  test("offers another try after a failed download, and doesn't say that there's nothing to replay", () => {
    expect(open("download")).toHaveTextContent("Couldn’t download Stockfish");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(readAgain).toHaveBeenCalledOnce();
  });

  test("says when this browser can't run it", () => {
    expect(open("engine")).toHaveTextContent("The engine couldn’t start");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("coming back to a set", () => {
  const DONE = Array.from({ length: 5 }, (_, i) => ({ key: `chesscom/${i}/white/12`, result: "first" }));
  const save = (session) =>
    sessionStorage.setItem("practice-session", JSON.stringify({ pattern: null, current: null, ...session }));
  const openPage = async () => {
    const { game, analysis } = await analyseRecorded("chesscom-031");
    useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, engineProblem: null });
    renderInEnglish(<PracticePage />);
  };
  const howItWent = () => screen.queryByRole("heading", { name: /^You found/ });

  test("shows how it went after a reload on the same day", async () => {
    save({ day: dayOf(), done: DONE });
    await openPage();

    expect(howItWent()).toBeVisible();
  });

  test("starts a new one the next day", async () => {
    save({ day: dayOf() - 1, done: DONE });
    await openPage();

    expect(howItWent()).toBeNull();
    expect(screen.getByRole("button", { name: "Show me" })).toBeVisible();
  });

  test("starts a new one when the player asks to replay their mistakes again", async () => {
    save({ day: dayOf(), done: DONE });
    renderInEnglish(<PracticeLink />);
    fireEvent.click(screen.getByRole("link"));
    await openPage();

    expect(howItWent()).toBeNull();
  });

  test("goes on with one that isn't finished", () => {
    save({ day: dayOf(), done: DONE.slice(0, 2) });
    renderInEnglish(<PracticeLink />);
    fireEvent.click(screen.getByRole("link"));

    expect(JSON.parse(sessionStorage.getItem("practice-session")).done).toHaveLength(2);
  });
});

test("waits for the saved games before it says how a set went", () => {
  localStorage.setItem("players", JSON.stringify({ lichess: "somebody" }));
  const done = [{ key: "lichess/abcd1234/12", result: "first" }];
  sessionStorage.setItem("practice-session", JSON.stringify({ pattern: null, day: dayOf(), done, current: null }));
  useLibrary.mockReturnValue({ games: [], storyOf: () => undefined, read: 0, readable: 0, areStoriesReady: false });

  renderInEnglish(<PracticePage />);

  expect(screen.queryByText(/^You found/)).toBeNull();
  localStorage.clear();
});
