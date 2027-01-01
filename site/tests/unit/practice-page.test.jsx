import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { download, DownloadError } from "@/engine/download.js";
import { PracticeLink } from "@/components/PracticeLink.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { readAgain } from "@/library/background-reading.js";
import { dayOf, findPuzzles, RESULTS } from "@/library/practice.js";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { prefersStillness } from "@/motion.js";
import { readPractised } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { tap } from "./support/tap.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/motion.js", () => ({ prefersStillness: vi.fn(() => false) }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));

vi.mock("@/library/background-reading.js", async (original) => ({ ...(await original()), readAgain: vi.fn() }));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  createBrowserEngine.mockReturnValue({ evaluate: sayItIsLosing, stop: vi.fn() });
});

test("offers another try, beside the next position, when Stockfish can't be downloaded for a move after the answer", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const evaluate = vi.fn(sayItIsLosing);
  createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  const heading = () => document.querySelector(".card h2");
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  await screen.findByRole("button", { name: /^a4\b/ });
  for (const square of [/^a4\b/, /^c2\b/]) await press(square);
  expect(screen.getByRole("heading", { name: "Next time" }).closest(".card")).not.toBeNull();
  evaluate.mockRejectedValue(new DownloadError("Failed to fetch"));

  for (const square of [/^f6\b/, /^e4\b/]) await press(square);
  expect(heading()).toHaveTextContent("Couldn’t download Stockfish");
  expect(screen.getByRole("button", { name: "See how you did" })).toBeVisible();
  evaluate.mockImplementation(sayItIsLosing);
  await press("Try again");

  expect(heading()).toHaveTextContent(/^What if 14….?Ne4\?$/);
});

test("remembers when a mistake was replayed, so that later games can be compared with it", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  await screen.findByRole("button", { name: /^a4\b/ });
  const before = Date.now();

  for (const name of [/^a4\b/, /^c2\b/]) await act(async () => fireEvent.click(screen.getByRole("button", { name })));

  const [{ result, at }] = Object.values(readPractised());
  expect(result).toBe(RESULTS.first);
  expect(at).toBeGreaterThanOrEqual(before);
});

test("says that Stockfish is downloading while a move waits for it", async () => {
  createBrowserEngine.mockReturnValue({ evaluate: () => new Promise(() => {}), stop: vi.fn() });
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, engineProblem: null });
  renderInEnglish(<PracticePage />);
  await screen.findByRole("button", { name: /^a4\b/ });
  act(() => download.set({ share: 0.5, isReady: false }));
  expect(document.querySelector(".card__download")).toBeNull();

  for (const name of [/^a4\b/, /^c2\b/]) await act(async () => fireEvent.click(screen.getByRole("button", { name })));

  expect(document.querySelector(".card__download")).toHaveTextContent("Downloading Stockfish");
  act(() => download.set({ share: null, isReady: false }));
});

test("marks the square of a move in the text after a tap, and brings the board into view", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  await screen.findByRole("button", { name: /^a4\b/ });
  const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
  const [move] = document.querySelectorAll(".card .move-text");

  tap(move);

  expect(move).toHaveClass("move-text--lit");
  expect(document.querySelectorAll(".pointed")).toHaveLength(1);
  expect(scroll.mock.contexts.map(({ className }) => className)).toEqual(["game__board"]);
});

describe("after a good move that isn't the best", () => {
  const SLIGHTLY_LOSING = -170;
  const heading = () => document.querySelector(".card h2");
  const button = (name) => within(document.querySelector(".card")).getByRole("button", { name });
  const press = (name) => act(async () => fireEvent.click(button(name)));
  const say = async (fen) => ({ ...(await sayItIsLosing(fen)), cp: SLIGHTLY_LOSING });
  let evaluate;

  beforeEach(async () => {
    countUse.mockClear();
    evaluate = vi.fn(say);
    createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
    const { game, analysis } = await analyseRecorded("chesscom-034");
    useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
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
    expect(countUse.mock.calls.filter(([use]) => use === "showBetter")).toHaveLength(1);
  });

  test("brings the board into view, and takes no moves until it's the player's own again", async () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    const squares = () => document.querySelectorAll(".game__position .board button").length;
    expect(squares()).toBe(64);

    await press("Show a better move");
    expect(scroll.mock.contexts.map(({ className }) => className)).toEqual(["game__board"]);
    expect(squares()).toBe(0);

    await press(/^Back to/);
    expect(squares()).toBe(64);
  });

  test("keeps it on the board when the answer to a move after the player's own arrives", async () => {
    const answer = Promise.withResolvers();
    evaluate.mockImplementation(async (fen) => {
      await answer.promise;
      return say(fen);
    });
    for (const name of [/^g8\b/, /^f8\b/, "Previous move"]) {
      await act(async () => fireEvent.click(screen.getByRole("button", { name })));
    }
    await press("Show a better move");
    await act(async () => answer.resolve());
    expect(heading()).toHaveTextContent("21.Rb7 is better");

    await press(/^Back to/);
    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
  });

  test("plays it while another piece is picked up", async () => {
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^c3\b/ })));
    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");

    await press("Show a better move");
    expect(heading()).toHaveTextContent("21.Rb7 is better");

    await press(/^Back to/);
    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
  });

  test("still offers it once the player has seen what comes next", async () => {
    await press(/^See what follows/);
    expect(document.querySelector(".card")).toHaveTextContent("The engine expects");

    await press("Show a better move");
    expect(heading()).toHaveTextContent("21.Rb7");
  });

  test("keeps the keyboard on the card when the pressed button goes away", async () => {
    for (const name of ["Show a better move", /^Back to/]) {
      button(name).focus();
      await press(name);
      expect(heading(), String(name)).toHaveFocus();
    }
  });

  test("keeps the keyboard on the button that plays the line, which can be pressed again", async () => {
    button(/^See what follows/).focus();

    await press(/^See what follows/);

    expect(button(/^See what follows/)).toHaveFocus();
  });

  test.each([
    ["click", "mouse", 2],
    ["tap", "touch", 1],
  ])("plays the better one after a double %s, whose second half lands on another button", async (_, type, count) => {
    const pressAt = (name, detail) => {
      fireEvent.pointerDown(button(name), { pointerType: type });
      return act(async () => fireEvent.click(button(name), { detail, clientX: 300, clientY: 300 }));
    };
    await pressAt("Show a better move", 1);
    await pressAt(/^Back to/, count);

    expect(heading()).toHaveTextContent("21.Rb7 is better");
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

test("stays in the puzzle when the player plays it again before their move is answered", async () => {
  const evaluate = vi.fn(sayItIsLosing);
  createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
  const { game, analysis } = await analyseRecorded("chesscom-003");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  await screen.findByRole("button", { name: /^e5\b/ });
  const answer = Promise.withResolvers();
  evaluate.mockImplementation(async (fen) => {
    await answer.promise;
    return sayItIsLosing(fen);
  });
  await press(/^e5\b/);
  await press(/^h8\b/);
  await press("Play it again");
  const asked = document.querySelector(".card h2").textContent;

  await act(async () => answer.resolve());

  expect(document.querySelector(".card h2").textContent).toEqual(asked);
});

test("skips one puzzle after a double tap", async () => {
  const recorded = await Promise.all(["chesscom-031", "chesscom-014", "chesscom-034"].map((id) => analyseRecorded(id)));
  const storyOf = ({ id }) => recorded.find(({ game }) => game.id === id).analysis;
  const games = recorded.map(({ game }) => game);
  useLibrary.mockReturnValue({ games, storyOf, engineProblem: null });
  renderInEnglish(<PracticePage />);
  for (let tap = 0; tap < 2; tap++) {
    const skip = screen.getByRole("button", { name: "Skip" });
    fireEvent.pointerDown(skip, { pointerType: "touch" });
    await act(async () => fireEvent.click(skip, { detail: 1, clientX: 100, clientY: 100 }));
  }

  expect(document.querySelector(".practice__progress")).toHaveTextContent("2 of 3");
  expect(countUse.mock.calls.filter(([name]) => name === "skip")).toHaveLength(1);
});

test("doesn't skip a puzzle with a second press where the button with the answer was", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);

  for (const name of ["Show me", "Skip"]) {
    const button = screen.getByRole("button", { name });
    fireEvent.pointerDown(button, { pointerType: "mouse" });
    await act(async () => fireEvent.click(button, { detail: 1, clientX: 700, clientY: 700 }));
  }

  expect(document.querySelector(".card__text")).toHaveTextContent(/It was Qxc2/);
  expect(countUse.mock.calls.filter(([name]) => name === "skip")).toEqual([]);
});

test("asks on the board, and lets a finger scroll it, only when that's what the player expects", async () => {
  prefersStillness.mockReturnValue(true);
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  const board = () => document.querySelector(".game__position .board");
  const prompt = () => board().querySelector(".board__prompt");
  const chance = () => document.querySelector(".chance-bar").innerHTML;
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  await screen.findByRole("button", { name: /^a4\b/ });
  expect(prompt()).toHaveTextContent("White to play");
  expect(board()).not.toHaveClass("board--scrolls");
  const before = chance();

  await press(/^a4\b/);
  await press(/^c2\b/);

  expect(prompt()).toBeNull();
  expect(board()).toHaveClass("board--scrolls");
  expect(chance()).not.toEqual(before);
  prefersStillness.mockReturnValue(false);
});

test("leads to the answer from a wrong move, and from the moves after it", async () => {
  const evaluate = async (fen) => ({ ...(await sayItIsLosing(fen)), cp: 1000 });
  createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  renderInEnglish(<PracticePage />);
  const heading = () => document.querySelector(".card h2");
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  await screen.findByRole("button", { name: /^a4\b/ });

  for (const [from, to, title] of [
    [/^a4\b/, /^a7\b/, "Qxa7+ isn’t best"],
    [/^b8\b/, /^a7\b/, /^What if 14….?Kxa7\?$/],
  ]) {
    await press(from);
    await press(to);
    expect(heading()).toHaveTextContent(title);
    expect(screen.getByRole("button", { name: "Show the move" })).toBeVisible();
  }
  await press("Show the move");

  expect(document.querySelector(".card__text")).toHaveTextContent(/It was Qxc2/);
  const counted = countUse.mock.calls.map(([name]) => name);
  expect(counted).toEqual(["startTry", "startReplay", "miss", "tryAnyMove", "showAnswer"]);
});

test("replays every mistake when the address has one that it doesn't know", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
  window.history.replaceState(null, "", "/practice?pattern=nonsense");
  renderInEnglish(<PracticePage />);
  window.history.replaceState(null, "", "/");

  expect(document.querySelector(".board")).not.toBeNull();
});

describe("with a site or a speed chosen", () => {
  const BLITZ = ["chesscom-031", "chesscom-014"];
  const RAPID = ["chesscom-034"];
  const progress = () => document.querySelector(".practice__progress");
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  const openAt = async (address, { unread = [], engineProblem = null } = {}) => {
    const recorded = await Promise.all([...BLITZ, ...RAPID].map((id) => analyseRecorded(id)));
    const storyOf = ({ id }) =>
      unread.includes(id) ? undefined : recorded.find(({ game }) => game.id === id).analysis;
    useLibrary.mockReturnValue({ games: recorded.map(({ game }) => game), storyOf, engineProblem });
    window.history.replaceState(null, "", address);
    return renderInEnglish(<PracticePage />);
  };
  afterEach(() => window.history.replaceState(null, "", "/"));

  test.each([
    ["/practice", "1 of 3"],
    ["/practice?speed=blitz", "1 of 2"],
    ["/practice?speed=rapid", "1 of 1"],
    ["/practice?site=chesscom&speed=blitz", "1 of 2"],
    ["/practice?site=nonsense&speed=nonsense", "1 of 3"],
  ])("replays only the mistakes of those games at %s", async (address, count) => {
    await openAt(address);

    expect(progress()).toHaveTextContent(count);
  });

  test("has nothing to replay on a site without mistakes", async () => {
    await openAt("/practice?site=lichess");

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Nothing to replay yet");
  });

  test("waits only for the games that it can replay", async () => {
    const { unmount } = await openAt("/practice?speed=rapid", { unread: BLITZ });
    expect(progress()).toHaveTextContent("1 of 1");
    unmount();

    await openAt("/practice?speed=blitz", { unread: BLITZ });
    expect(screen.getByRole("status")).toHaveTextContent("Looking for positions");
  });

  test("offers the other games' mistakes once the chosen ones are done", async () => {
    await openAt("/practice?speed=rapid");
    await press("Skip");
    await press("Replay more");

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("That’s all of these for today");
    expect(screen.getByRole("link", { name: "Replay the others" })).toHaveAttribute("href", "/practice");
  });

  test.each([null, "download"])(
    "offers the others from the start while they're still to be read, with the problem %s",
    async (engineProblem) => {
      const { unmount } = await openAt("/practice?speed=rapid", { unread: BLITZ, engineProblem });
      await press("Skip");
      await press("Replay more");
      const ending = document.querySelector(".message").outerHTML;
      expect(ending).toContain("Replay the others");
      unmount();

      await openAt("/practice?speed=rapid");
      expect(document.querySelector(".message").outerHTML).toBe(ending);
    },
  );

  test("doesn't move its buttons when a game that's read last has nothing to replay", async () => {
    const done = await analyseRecorded("chesscom-034");
    const last = await analyseRecorded("chesscom-047", { onlyTheStory: true });
    expect(findPuzzles([last.game], () => last.analysis)).toEqual([]);
    let isRead = false;
    const storyOf = ({ id }) => (id === done.game.id ? done.analysis : isRead ? last.analysis : undefined);
    useLibrary.mockReturnValue({ games: [done.game, last.game], storyOf, engineProblem: null });
    window.history.replaceState(null, "", "/practice?speed=rapid");
    const { rerender } = renderInEnglish(<PracticePage />);
    await press("Skip");
    await press("Replay more");
    const ending = document.querySelector(".message").outerHTML;
    expect(ending).toContain("Replay the others");

    isRead = true;
    rerender(<PracticePage />);

    expect(document.querySelector(".message").outerHTML).toBe(ending);
  });

  test("offers nothing more once every mistake is done", async () => {
    await openAt("/practice");
    for (let i = 0; i < 3; i++) await press("Skip");
    await press("Replay more");

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("That’s all for today");
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["All your games"]);
  });

  test("doesn't wait for a won game", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-034");
    const won = { ...game, id: "won", result: "won" };
    const storyOf = ({ id }) => (id === "won" ? undefined : analysis);
    useLibrary.mockReturnValue({ games: [game, won], storyOf, engineProblem: null });
    renderInEnglish(<PracticePage />);
    expect(progress()).toHaveTextContent("1 of 1");

    await press("Skip");

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You found 0 of 1");
  });

  test("keeps a set for the games that it was made of, and starts another for others", async () => {
    const { unmount } = await openAt("/practice?speed=blitz");
    await press("Skip");
    expect(progress()).toHaveTextContent("2 of 2");
    unmount();

    const again = await openAt("/practice?speed=blitz");
    expect(progress()).toHaveTextContent("2 of 2");
    again.unmount();

    const rapid = await openAt("/practice?speed=rapid");
    expect(progress()).toHaveTextContent("1 of 1");
    await press("Skip");
    rapid.unmount();

    await openAt("/practice?site=chesscom&speed=rapid");
    expect(screen.queryByText(/^You found/)).toBeNull();
  });
});

test("says whose turn it is on the board, until the answer is on it", async () => {
  vi.useFakeTimers();
  const { game, analysis } = await analyseRecorded("chesscom-031");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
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
  useLibrary.mockReturnValue({ games, storyOf, engineProblem: null });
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
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, isChecking: false });

  renderInEnglish(<PracticePage />);

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Nothing to replay yet");
  expect(screen.getByRole("link", { name: "All your games" })).toHaveAttribute("href", "/games");
});

describe("when Stockfish couldn't read the games", () => {
  const open = (engineProblem) => {
    useLibrary.mockReturnValue({ games: [recordedGame("chesscom-031")], storyOf: () => undefined, engineProblem });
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
    useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, engineProblem: null });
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

  test("starts a new one after a shorter one, once the player has seen how it went", async () => {
    const replayAgain = () => {
      const { unmount } = renderInEnglish(<PracticeLink />);
      fireEvent.click(screen.getByRole("link"));
      unmount();
      return JSON.parse(sessionStorage.getItem("practice-session"));
    };
    save({ day: dayOf(), done: DONE.slice(0, 2) });
    await openPage();
    expect(replayAgain().done).toHaveLength(2);
    cleanup();

    const { game, analysis } = await analyseRecorded("chesscom-031");
    const [{ key }] = findPuzzles([game], () => analysis);
    save({ day: dayOf(), done: [...DONE.slice(0, 1), { key, result: "first" }] });
    await openPage();
    expect(howItWent()).toBeVisible();
    cleanup();
    await openPage();
    expect(howItWent()).toBeVisible();
    cleanup();

    expect(replayAgain().done).toHaveLength(0);
  });

  test("goes on with one that got another mistake after the player saw how it went", () => {
    save({ day: dayOf(), done: DONE.slice(0, 3), summedUp: 2 });
    renderInEnglish(<PracticeLink />);
    fireEvent.click(screen.getByRole("link"));

    expect(JSON.parse(sessionStorage.getItem("practice-session")).done).toHaveLength(3);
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
  useLibrary.mockReturnValue({ games: [], storyOf: () => undefined, areStoriesReady: false });

  renderInEnglish(<PracticePage />);

  expect(screen.queryByText(/^You found/)).toBeNull();
  localStorage.clear();
});
