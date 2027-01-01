import { act, fireEvent, screen, within } from "@testing-library/react";
import { Chess } from "chess.js";
import { analyseGame } from "@insights/analysis.js";
import { toUci } from "@insights/board.js";
import { formatClock } from "@insights/clocks.js";
import { createGame } from "@insights/game.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { download, DownloadError } from "@/engine/download.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { prefersStillness } from "@/motion.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { tap } from "./support/tap.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));

vi.mock("@/motion.js", () => ({ prefersStillness: vi.fn(() => false) }));

vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));

const onTryAgain = vi.fn();
const heading = () => document.querySelector(".card h2");
const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

async function open(id, { evaluate = vi.fn(), result, ...changes } = {}) {
  createBrowserEngine.mockReturnValue({ evaluate, stop: vi.fn() });
  const { game: recorded, analysis } = await analyseRecorded(id);
  const game = { ...recorded, result: result ?? recorded.result };
  const view = (more) => (
    <GameView game={game} analysis={{ ...analysis, ...more }} line={null} onTryAgain={onTryAgain} />
  );
  const { rerender } = renderInEnglish(view(changes));
  return { game, analysis, update: (more) => rerender(view(more)) };
}

test("goes back to the story when the key move that it shows is gone", async () => {
  const { analysis, update } = await open("chesscom-031");
  await press(/^13\.Qa4/);
  expect(heading()).toHaveTextContent("13.Qa4");

  update({ moments: analysis.moments.filter(({ isTurn }) => isTurn) });

  expect(heading()).toHaveTextContent("Move 14 decided it");
});

test.each([
  ["lost", 85, "Move 14 let the win go", "The move that let the win go"],
  ["lost", 65, "Move 14 gave up your lead", "The move that gave up your lead"],
  ["lost", 50, "Move 14 was the turning point", "The turning point"],
  ["drew", 85, "Move 14 let the win go", "The move that let the win go"],
  ["drew", 50, "Move 14 was the turning point", "The turning point"],
])(
  "the card and the list agree about the turning move of a game that the player %s, from %d",
  async (result, before, title, row) => {
    const { story, moments } = (await analyseRecorded("chesscom-031")).analysis;
    await open("chesscom-031", {
      result,
      story: { ...story, isFinal: false },
      moments: moments.map((moment) => (moment.isTurn ? { ...moment, before } : moment)),
    });

    expect(heading()).toHaveTextContent(title);
    expect(document.querySelector(".moment--turn .moment__text")).toHaveTextContent(row);
  },
);

test("lists the moves when asked, marks the one on the board, and goes to the one pressed", async () => {
  await open("chesscom-031");
  const moves = () => screen.queryAllByRole("button", { name: /^(Nb5|Qa4)$/ });
  expect(moves()).toEqual([]);

  await press("Show all 20");
  expect(document.querySelector(".move-list [aria-current]")).toHaveTextContent("Nb5");
  await press("Qa4");
  expect(heading()).toHaveTextContent("13.Qa4");

  await press("Hide");
  expect(moves()).toEqual([]);
});

describe("pointing at a move in the text", () => {
  const lit = () => Array.from(document.querySelectorAll(".move-text--lit"), ({ textContent }) => textContent);
  const marked = () => document.querySelectorAll(".pointed").length;
  const pointAt = (move) => fireEvent.pointerEnter(move, { pointerType: "mouse" });

  test("lights up the move and its square, and neither after another move and back, until the mouse moves again", async () => {
    await open("chesscom-031");
    pointAt(within(document.querySelector(".card")).getByText("Bxa4"));
    expect([lit(), marked()]).toEqual([["Bxa4"], 1]);

    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });

    expect(heading()).toHaveTextContent("Move 14 decided it");
    expect([lit(), marked()]).toEqual([[], 0]);

    fireEvent.pointerMove(within(document.querySelector(".card")).getByText("Bxa4"), { pointerType: "mouse" });
    expect([lit(), marked()]).toEqual([["Bxa4"], 1]);
  });

  test("brings the board into view after a tap, with the mark still there", async () => {
    await open("chesscom-031");
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");

    tap(within(document.querySelector(".card")).getByText("Bxa4"));

    expect([lit(), marked()]).toEqual([["Bxa4"], 1]);
    expect(scroll.mock.contexts.map(({ className }) => className)).toEqual(["game__board"]);
  });

  test("lights up the same move in the card and in its row, because the row can be out of view", async () => {
    await open("chesscom-031");
    await press(/^13…⁠Nf6/);

    pointAt(within(document.querySelector(".moments")).getByText("Nb5"));

    expect(lit()).toEqual(["Nb5", "Nb5"]);
  });
});

test("shows the time that each player spent", async () => {
  const { game } = await open("chesscom-031");
  const spent = (isMine) => game.moves.filter(({ mine }) => mine === isMine).reduce((sum, move) => sum + move.spent, 0);

  const totals = Array.from(document.querySelectorAll(".pace__total"), ({ textContent }) => textContent);

  expect(totals).toEqual([`You ${formatClock(spent(true))}`, `Them ${formatClock(spent(false))}`]);
});

test("has no empty card when a game has no key moves", async () => {
  await open("chesscom-095");

  expect(document.querySelector(".moments__list")).toBeEmptyDOMElement();
});

describe("after a good move that isn't the best", () => {
  const SLIGHTLY_LOSING = -170;
  const say = async (fen) => ({ ...(await sayItIsLosing(fen)), cp: SLIGHTLY_LOSING });
  let evaluate;

  beforeEach(async () => {
    countUse.mockClear();
    evaluate = vi.fn(say);
    await open("chesscom-034", { evaluate });
    for (const name of ["Try it yourself", /^f3\b/, /^d2\b/]) await press(name);
    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
  });

  test("shows the better one from there, and goes back to the player's own without counting another try", async () => {
    await press("Show a better move");
    expect(heading()).toHaveTextContent("21.Rb7 is better");
    await press(/^Back to.*Nd2$/);

    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
    expect(countUse.mock.calls.filter(([use]) => use === "startTry")).toHaveLength(1);
  });

  test("takes the keyboard to the card's title on the way back, not to the way back from there", async () => {
    await press("Show a better move");
    const back = screen.getByRole("button", { name: /^Back to.*Nd2$/ });
    back.focus();
    await act(async () => fireEvent.click(back));

    expect(screen.getByRole("button", { name: /^Back to.*Qa5$/ })).toBeVisible();
    expect(heading()).toHaveFocus();
  });

  test("stays on the player's own when the answer to a move after it arrives", async () => {
    const answer = Promise.withResolvers();
    evaluate.mockImplementation(async (fen) => {
      await answer.promise;
      return say(fen);
    });
    for (const name of [/^g8\b/, /^f8\b/, "Previous move"]) await press(name);
    await press("Show a better move");
    await press(/^Back to.*Nd2$/);

    await act(async () => answer.resolve());

    expect(heading()).toHaveTextContent("Nd2 is good, but there’s better");
  });

  test("stops on the better move when the player prefers less motion", async () => {
    prefersStillness.mockReturnValue(true);
    vi.useFakeTimers();
    await press("Show a better move");

    for (let second = 0; second < 5; second++) await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(screen.getByRole("button", { name: "Next move" })).toHaveAttribute("aria-disabled", "false");
    vi.useRealTimers();
    prefersStillness.mockReturnValue(false);
  });

  test("still offers it after what follows the player's own", async () => {
    await press(/^See what follows/);
    expect(document.querySelector(".card")).toHaveTextContent("The engine expects");

    await press("Show a better move");
    expect(heading()).toHaveTextContent("21.Rb7 is better");
  });
});

describe("when only a part of the game was explained", () => {
  const note = () => document.querySelector(".moments__note");

  test("says that Stockfish couldn't be downloaded, and offers another try", async () => {
    await open("chesscom-031", { phase: "interrupted", problem: "download" });
    expect(heading()).toHaveTextContent("Move 14 decided it");
    expect(note()).toHaveTextContent("Couldn’t download Stockfish");

    await press("Try again");

    expect(onTryAgain).toHaveBeenCalledOnce();
  });

  test("waits with the tip and the question about it while another move could replace the tip", async () => {
    const onlyTurn = (await analyseRecorded("chesscom-010")).analysis.moments.filter(({ isTurn }) => isTurn);
    const advice = () => document.querySelector(".advice");
    const question = () => screen.queryByText("Was this useful?");

    const { update } = await open("chesscom-010", { phase: "explaining", moments: onlyTurn });
    expect(advice()).toHaveTextContent("Next timeChecking the other moves…");
    expect(question()).toBeNull();

    update({ phase: "complete" });
    expect(advice()).toHaveTextContent("Rxd8. It took you 1 second");
    expect(question()).toBeVisible();
  });

  test("leaves out a tip that it can't be sure of, and keeps a reply that's being written while it tries again", async () => {
    const onlyTurn = (await analyseRecorded("chesscom-010")).analysis.moments.filter(({ isTurn }) => isTurn);
    const { update } = await open("chesscom-010", { phase: "interrupted", problem: "download", moments: onlyTurn });
    expect(document.querySelector(".advice")).toBeNull();
    await press("No");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "half a sentence" } });

    update({ phase: "explaining", moments: onlyTurn });
    expect(document.querySelector(".advice")).toHaveTextContent("Checking the other moves…");
    update({ phase: "complete" });

    expect(screen.getByRole("textbox")).toHaveValue("half a sentence");
  });

  test("offers nothing when this browser can't go on", async () => {
    await open("chesscom-031", { phase: "interrupted", problem: "engine" });

    expect(note()).toBeNull();
  });
});

describe("when Stockfish can't be downloaded for the move that the player asks about", () => {
  async function failAfter(button, { id, first = [] }) {
    vi.spyOn(console, "error").mockReturnValue();
    const evaluate = vi.fn(sayItIsLosing);
    await open(id, { evaluate });
    for (const name of first) await press(name);
    const before = heading().textContent;
    evaluate.mockRejectedValueOnce(new DownloadError("Failed to fetch"));
    await press(button);
    expect(heading()).toHaveTextContent("Couldn’t download Stockfish");
    return before;
  }

  test.each([
    ["Show a better move", { id: "chesscom-047" }, "40.Rf8+"],
    [/^What if/, { id: "chesscom-054", first: ["Show a better move"] }, /^What if 52…/],
  ])("says so after %s, and asks again", async (button, steps, expected) => {
    await failAfter(button, steps);

    await press("Try again");

    expect(heading()).toHaveTextContent(expected);
  });

  test.each([
    ["fails", () => Promise.reject(new DownloadError("Failed to fetch")), "Couldn’t download Stockfish"],
    ["arrives", sayItIsLosing, /^What if 52…/],
  ])("answers a question about a line that plays on while the download %s", async (_, answer, expected) => {
    vi.spyOn(console, "error").mockReturnValue();
    const evaluate = vi.fn(async (fen) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return answer(fen);
    });
    await open("chesscom-054", { evaluate });
    vi.useFakeTimers();
    await press("Show a better move");

    await press(/^What if/);
    await act(() => vi.advanceTimersByTimeAsync(1600));

    expect(heading()).toHaveTextContent(expected);
    vi.useRealTimers();
  });

  test.each([
    ["a tried move", "chesscom-031", ["Try it yourself", /^a4\b/, /^c2\b/]],
    ["a better move", "chesscom-047", ["Show a better move"]],
  ])("says that Stockfish is downloading while %s waits for it, and not after that", async (_, id, steps) => {
    const answer = Promise.withResolvers();
    await open(id, { evaluate: vi.fn(async (fen) => (await answer.promise)(fen)) });
    const waiting = () => document.querySelector(".card__text .card__download");
    act(() => download.set({ share: 0.5, isReady: false }));
    expect(waiting()).toBeNull();

    for (const name of steps) await press(name);
    expect(waiting()).toHaveTextContent(/^Downloading Stockfish[\d.]+ MB$/);

    act(() => download.set({ share: null, isReady: true }));
    expect(waiting()).toBeNull();
    await act(async () => answer.resolve(sayItIsLosing));
    expect(waiting()).toBeNull();
  });

  test("goes back to the game when the player prefers that", async () => {
    const before = await failAfter("Show a better move", { id: "chesscom-047" });

    await press("Back to the game");

    expect(heading()).toHaveTextContent(before);
  });
});

test("a card's puzzle can be solved when only a knight gives mate", async () => {
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(), stop: vi.fn() });
  const moves = "a3 f6 a4 Kf7 e4 Kg6 h3 h6 h4 Kh7 e5 e6 exf6 Bb4 f7 Ba5 b4 Qg5 hxg5 Bxb4 gxh6 g6 Nf3 d6";
  const game = createGame({
    ...recordedGame("lichess-149"),
    side: "white",
    timeControl: null,
    moves: moves.split(" "),
  });
  const analysis = await analyseGame(game, { evaluate: sayItIsLosing }, { startsWithHook: true });
  expect(analysis.hook).toMatchObject({ kind: "missedMate", played: "hxg5" });

  renderInEnglish(<GameView game={game} analysis={analysis} line={null} isFromCard />);
  expect(heading()).toHaveTextContent("Find the mate");
  expect(screen.getByRole("button", { name: "Show me" })).toBeVisible();
  await press(/^f7\b/);
  await press(/^f8\b/);

  expect(heading()).toHaveTextContent("Checkmate");

  await press(/^Back to/);
  await press("Find the mate");
  await press("Show me");
  expect(document.querySelector(".card")).toHaveTextContent("f8=N#");
});

test("offers no better move when the opponent's last move stalemated a losing player", async () => {
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(), stop: vi.fn() });
  const { moves, ...rest } = recordedGame("lichess-149");
  const game = createGame({ ...rest, side: "white", timeControl: null, moves: moves.map(({ san }) => san) });
  const blackIsWinning = {
    async evaluate(fen) {
      const [move] = new Chess(fen).moves({ verbose: true });
      return { cp: fen.includes(" w ") ? -1000 : 1000, mate: null, pv: [toUci(move)] };
    },
  };
  const analysis = await analyseGame(game, blackIsWinning);
  expect(analysis.moments.at(-1)).toMatchObject({ isTurn: true, mine: false, reason: { kind: "stalemate" } });

  renderInEnglish(<GameView game={game} analysis={analysis} line={null} />);

  expect(document.querySelector(".card")).toHaveTextContent("is a draw at once");
  expect(screen.queryByRole("button", { name: /^Show the move|^Show why/ })).toBeNull();
});
