import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { DOUBLE_TAP_MS } from "@/double-press.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { measureBoards, pointerOn } from "./support/on-the-board.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));

vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));

const PLAYER_WITH_WHITE = "chesscom-031";
const PLAYER_UNDER_1000 = "chesscom-012";
const STORY = "Move 14 decided it";
const WAY_BACK = /^Back to ?14/;
const HINT = "You can also play any move on the board.";

const heading = () => document.querySelector(".card h2").textContent;
const swing = () => document.querySelector(".card__swing")?.textContent ?? null;
const words = () => document.querySelector(".card__text p").textContent.replaceAll("\u2060", "");
const board = () => document.querySelector(".board");
const position = () => screen.getByRole("group", { name: /^After |^Start/ });
const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const count = (name) => countUse.mock.calls.filter(([use]) => use === name).length;
const say = (score) => async (fen) => ({ ...(await sayItIsLosing(fen)), cp: null, mate: null, ...score });

async function open(id = PLAYER_WITH_WHITE, evaluate = sayItIsLosing) {
  const engine = { evaluate: vi.fn(evaluate), stop: vi.fn() };
  createBrowserEngine.mockReturnValue(engine);
  const { game, analysis } = await analyseRecorded(id);
  renderInEnglish(<GameView game={game} analysis={analysis} line={null} />);
  return engine;
}

async function tryMove(from, to) {
  for (const square of [from, to]) await press(new RegExp(`^${square}\\b`));
}

const readCard = () => ({
  heading: heading(),
  swing: swing(),
  sentences: Array.from(document.querySelectorAll(".card__text p"), ({ textContent }) => textContent),
  buttons: Array.from(document.querySelectorAll(".card button"))
    .filter((button) => !button.closest("[hidden]"))
    .map(({ textContent }) => textContent),
});

function holdAnswers() {
  const { promise, resolve } = Promise.withResolvers();
  const evaluate = async (fen) => {
    await promise;
    return sayItIsLosing(fen);
  };
  return { evaluate, release: () => act(async () => resolve()) };
}

beforeEach(() => localStorage.clear());

test("answers a move that's played on the board, and goes back to where the page was", async () => {
  await open();
  expect(heading()).toEqual(STORY);
  expect(position()).toHaveAccessibleName("After 14.Nb5");

  await tryMove("a4", "c2");

  expect(heading()).toEqual("Qxc2 works");
  expect(words()).toMatch(/^That takes their bishop\./);
  expect(position()).toHaveAccessibleName("After 14.Qxc2");

  await press(WAY_BACK);
  expect(heading()).toEqual(STORY);
  expect(position()).toHaveAccessibleName("After 14.Nb5");
});

test("says what a move does where the page knows no better one", async () => {
  await open();
  await press("First move");

  await tryMove("e2", "e4");

  expect(heading()).toEqual("What if 1.e4?");
  expect(swing()).toMatch(/^Your chances: \d+%/);
  expect(words()).toMatch(/^Their best answer is 1…/);
  expect(count("tryAnyMove")).toBe(1);
  expect(count("startTry")).toBe(0);
  await press("Back to the start");
  expect(position()).toHaveAccessibleName("Start");
});

describe('the same move, with and without "Try it yourself"', () => {
  test.each([
    ["a good move", -1000, "c2", "Qxc2 works"],
    ["a move that only helps", -170, "c2", "Qxc2 helps, but there’s better"],
    ["a wrong move", 1000, "a7", "Qxa7+ isn’t best"],
  ])("gets the same answer for %s, and counts the same", async (_, cp, to, title) => {
    await open(PLAYER_WITH_WHITE, say({ cp }));
    await tryMove("a4", to);
    const onTheBoard = [readCard(), countUse.mock.calls];
    expect(heading()).toEqual(title);
    expect(onTheBoard[0].buttons.filter((name) => WAY_BACK.test(name.replaceAll("\u2060", "")))).toHaveLength(1);
    cleanup();
    localStorage.clear();
    countUse.mockClear();

    await open(PLAYER_WITH_WHITE, say({ cp }));
    await press("Try it yourself");
    await tryMove("a4", to);

    expect(readCard()).toEqual(onTheBoard[0]);
    const uses = countUse.mock.calls.map(([use]) => use);
    expect([...uses, "startOnBoard", "findBoard"].toSorted()).toEqual(onTheBoard[1].map(([use]) => use).toSorted());
    expect(count("startTry")).toBe(1);
    expect(count("tryAnyMove")).toBe(0);
  });
});

describe("picking up another piece after an answer", () => {
  const wrong = say({ cp: 1000 });

  test("keeps the answer on the card, and letting go shows its board again", async () => {
    await open(PLAYER_WITH_WHITE, wrong);
    await press("Try it yourself");
    await tryMove("a4", "a7");
    const answer = readCard();

    await press(/^c3\b/);
    expect(readCard()).toEqual(answer);
    expect(position()).toHaveAccessibleName(/^After 13…/);
    expect(document.querySelector(".board__prompt")).toBeNull();

    await press(/^c3\b/);
    expect(readCard()).toEqual(answer);
    expect(position()).toHaveAccessibleName("After 14.Qxa7+");
  });

  test("tries the next move without going back first, and counts one puzzle with two wrong moves", async () => {
    await open(PLAYER_WITH_WHITE, wrong);
    await tryMove("a4", "a7");

    await tryMove("h2", "h3");

    expect(heading()).toEqual("h3 isn’t best");
    expect([count("startTry"), count("miss")]).toEqual([1, 2]);
  });

  test.each([
    ["the answer", sayItIsLosing, "Qxa7+ works"],
    [
      "nothing, because the download failed,",
      () => Promise.reject(new DownloadError("Failed to fetch")),
      "Couldn’t download Stockfish",
    ],
  ])("still shows what came in the meantime: %s", async (_, answer, title) => {
    vi.spyOn(console, "error").mockReturnValue();
    const { promise, resolve } = Promise.withResolvers();
    await open(PLAYER_WITH_WHITE, (fen) => promise.then(() => answer(fen)));
    await tryMove("a4", "a7");
    await press(/^c3\b/);
    expect(heading()).toMatch(/^Checking/);

    await act(async () => resolve());
    expect(heading()).toEqual(title);
    await press(/^c3\b/);

    expect(heading()).toEqual(title);
    expect(position()).toHaveAccessibleName("After 14.Qxa7+");
  });
});

test("asks the same question at a position, whichever way the player came to it", async () => {
  const cards = [];
  for (const from of ["First move", "Last move"]) {
    await open(PLAYER_WITH_WHITE, say({ cp: 1000 }));
    await press(from);
    const step = from === "First move" ? "Next move" : "Previous move";
    while (!/^After 12…/.test(position().getAttribute("aria-label"))) await press(step);
    await tryMove("d4", "d3");
    cards.push(readCard());
    expect([count("startOnBoard"), count("startTry"), count("tryAnyMove")]).toEqual([1, 1, 0]);
    countUse.mockClear();
    cleanup();
  }

  expect(cards[0].heading).toEqual("Qd3 isn’t best");
  expect(cards[1]).toEqual(cards[0]);
});

test.each([
  ["before the player's own move", [/^13.Qg3/, "Previous move"]],
  ["after the opponent's move", [/^12….?Bg4/]],
  ['with "Try it yourself" on the opponent\'s move', [/^12….?Bg4/, "Try it yourself"]],
])("never calls the move from the game good where the opponent slipped too, %s", async (_, presses) => {
  await open("chesscom-035", say({ cp: -400 }));
  for (const name of presses) await press(name);

  await tryMove("f3", "g3");

  expect(heading()).toEqual("Qg3 isn’t best");
  expect([count("miss"), count("solveFirst")]).toEqual([1, 0]);
});

test("asks about the end of a game that the clock decided, whichever key move was open before", async () => {
  await open("chesscom-047", say({ cp: -400 }));
  await press(/^30.Kh2/);
  await press("Last move");
  const before = heading();

  await tryMove("h1", "h2");

  expect(heading()).toEqual("Kh2 works");
  expect([count("solveFirst"), count("tryAnyMove")]).toEqual([1, 0]);
  await press("Previous move");
  expect(heading()).toEqual(before);
});

test("forgets a try that was taken back once the player returns to the line that it came from", async () => {
  await open(PLAYER_WITH_WHITE, say({ cp: 1000 }));
  await press("Show a better move");
  await press("First move");
  await tryMove("a4", "b3");
  await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
  await tryMove("b3", "a7");
  expect(heading()).toEqual("Qxa7+ isn’t best");
  await press("Previous move");
  const shown = readCard();

  await press(/^c3\b/);

  expect(readCard()).toEqual(shown);
});

test("forgets the last answer when the player goes on through a line, whatever they pick up there", async () => {
  await open(PLAYER_WITH_WHITE, say({ cp: 1000 }));
  await press("Show a better move");
  await press("First move");
  await tryMove("a4", "b3");
  await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));
  await press(/^b3\b/);
  expect(heading()).toEqual("Qb3 isn’t best");
  await press("Next move");
  const shown = readCard();

  await press(/^f6\b/);

  expect(readCard()).toEqual(shown);
});

describe("what gets counted for one puzzle", () => {
  const SOLVING = ["startTry", "startOnBoard", "miss", "showAnswer", "solveFirst", "solveLater", "solveShown"];
  const counted = () => SOLVING.filter((name) => count(name) > 0).map((name) => `${name} ${count(name)}`);
  const isWrong = (fen) => fen.startsWith("1k1r1b1r/Qp");
  const judge = async (fen) => ({ ...(await sayItIsLosing(fen)), cp: isWrong(fen) ? 1000 : -1000, mate: null });

  test.each([
    ["the step button", () => press("Previous move")],
    ["the card's button", () => press(WAY_BACK)],
  ])("a right move after a wrong one is found later, by %s", async (_, goBack) => {
    await open(PLAYER_WITH_WHITE, judge);
    await tryMove("a4", "a7");
    expect(heading()).toEqual("Qxa7+ isn’t best");
    await goBack();

    await tryMove("a4", "c2");

    expect(heading()).toEqual("Qxc2 works");
    expect(counted()).toEqual(["startTry 1", "startOnBoard 1", "miss 1", "solveLater 1"]);
  });

  test.each([
    ["the page showed it", "Show a better move", "First move", []],
    ["the player gave up", "Try it yourself", null, ["showAnswer 1"]],
  ])("a right move isn't found when %s", async (_, button, back, shown) => {
    await open(PLAYER_WITH_WHITE, judge);
    await press(button);
    if (back) await press(back);
    else await press("Show me");

    await tryMove("a4", "c2");

    expect(counted().filter((name) => !name.startsWith("startOnBoard"))).toEqual([
      "startTry 1",
      ...shown,
      "solveShown 1",
    ]);
  });

  test.each([
    ["counts once for a player who started there", [], 1],
    ["doesn't count for one who was asked for a move", ["Try it yourself"], 0],
  ])("finding out that the board takes moves %s", async (_, presses, times) => {
    await open(PLAYER_WITH_WHITE, judge);
    for (const name of presses) await press(name);

    await tryMove("a4", "a7");
    await tryMove("b8", "a7");

    expect(count("findBoard")).toEqual(times);
  });

  test("the moves after it are tried for their own sake", async () => {
    await open(PLAYER_WITH_WHITE, judge);
    await tryMove("a4", "a7");

    await tryMove("b8", "a7");

    expect([count("startTry"), count("tryAnyMove")]).toEqual([1, 1]);
  });
});

test("offers the better move right where it says that there is one", async () => {
  await open(PLAYER_WITH_WHITE, say({ cp: 1000 }));
  await tryMove("a4", "a7");
  expect(heading()).toEqual("Qxa7+ isn’t best");

  await press("Show the move");

  expect(words()).toMatch(/^It was Qxc2/);
  expect(position()).toHaveAccessibleName(/^After 13…/);
  expect(screen.getByRole("button", { name: WAY_BACK })).toBeVisible();
});

test("compares a move that only helps with the one from the game", async () => {
  await open(PLAYER_WITH_WHITE, say({ cp: -170 }));

  await tryMove("a4", "c2");

  expect(heading()).toEqual("Qxc2 helps, but there’s better");
  expect(words()).toMatch(/^Nb5 left you at \d+%\. Their best answer is /);
  await press("See what follows");
  expect(words()).toMatch(/^Nb5 left you at \d+%\. The engine expects /);
});

test.each([
  ["stays the same", 250, "Qc8 isn’t best", /^(?!.*O-O left you)/],
  ["changes", 170, "Qc8 helps, but there’s better", /^After O-O you were losing\./],
])("says that a move helps a player who reads words only when the word %s", async (_, cp, title, comparison) => {
  await open("chesscom-000", say({ cp }));
  await press("First move");
  await press("Last move");
  while (!/^After 14\.cxd5|^After 14/.test(position().getAttribute("aria-label"))) await press("Previous move");

  await tryMove("d8", "c8");

  expect(heading()).toEqual(title);
  expect(words()).toMatch(comparison);
});

test("waits for the player's next move in a win over several, without giving it away", async () => {
  await open("chesscom-014", say({ cp: -430 }));
  await tryMove("b8", "c6");
  expect(heading()).toEqual("Nc6 works");
  expect(screen.queryByRole("button", { name: "See what follows" })).toBeNull();
  expect([count("solvePart"), count("solveFirst")]).toEqual([1, 0]);

  await press("Find move 2 of 2");
  expect(position()).toHaveAccessibleName("After 16.Nc3");
  expect(count("findNext")).toBe(1);
  await tryMove("d5", "d4");

  expect(heading()).toEqual("That’s the whole line");
  expect(screen.queryByRole("button", { name: "See what follows" })).toBeNull();
  expect([count("solvePart"), count("solveFirst"), count("miss")]).toEqual([1, 1, 0]);
});

test.each([
  [
    "chesscom-031",
    "h2",
    "h3",
    "c3",
    ["Next: move 13", "Show a better move", "See what follows", "What if 14…Bxa4?", "Back to 14.Nb5"],
  ],
  ["chesscom-014", "b8", "c6", "c7", ["Find move 2 of 2", "Back to 15…Bh6"]],
])(
  "does what each button of an answer says while another piece is picked up: %s",
  async (id, from, to, other, names) => {
    const pressAfter = async (index, squares) => {
      await open(id, say({ cp: -430 }));
      await press("Try it yourself");
      await tryMove(from, to);
      for (const square of squares) await press(new RegExp(`^${square}\\b`));
      const buttons = Array.from(document.querySelectorAll(".card__text ~ .buttons button, .card__link button"));
      const name = buttons[index].textContent;
      await act(async () => fireEvent.click(buttons[index]));
      const shown = { name, card: readCard(), position: position().getAttribute("aria-label") };
      cleanup();
      return shown;
    };

    for (const [index, name] of names.entries()) {
      const shown = await pressAfter(index, []);
      expect(shown.name.replaceAll("\u2060", "")).toEqual(name);
      expect(await pressAfter(index, [other])).toEqual(shown);
    }
  },
);

test("gives the way back only together with the answer, so that no button takes another's place", async () => {
  const { evaluate, release } = holdAnswers();
  await open(PLAYER_WITH_WHITE, evaluate);
  await tryMove("a4", "c2");
  expect(screen.queryByRole("button", { name: WAY_BACK })).toBeNull();

  await release();

  expect(screen.getByRole("button", { name: WAY_BACK })).toBeVisible();
});

describe("the hint that the board takes any move", () => {
  const hint = () => screen.queryByText(HINT);

  test("goes once a move was tried, and stays away on the next visit", async () => {
    await open();
    expect(hint()).toBeVisible();
    expect(position()).toHaveAccessibleDescription(HINT);

    await tryMove("a4", "c2");
    await press(WAY_BACK);
    expect(hint()).toBeNull();
    expect(position()).not.toHaveAccessibleDescription();
    cleanup();

    await open();
    expect(heading()).toEqual(STORY);
    expect(hint()).toBeNull();
  });

  test('stays for a player who has only answered "Try it yourself"', async () => {
    await open();
    await press("Try it yourself");
    expect(hint()).toBeNull();

    await tryMove("a4", "c2");
    await press(WAY_BACK);

    expect(hint()).toBeVisible();
  });
});

test("goes on for both sides, and walks back through each move with its own answer", async () => {
  await open(PLAYER_WITH_WHITE, say({ cp: 1000 }));
  await tryMove("a4", "a7");
  await tryMove("b8", "a7");
  await tryMove("a2", "a4");
  expect(heading()).toEqual("What if 15.a4?");

  const seen = [];
  for (let step = 0; step < 4; step++) {
    await press("Previous move");
    seen.push(heading());
  }

  expect(seen).toEqual([expect.stringMatching(/^What if 14….?Kxa7\?$/), "Qxa7+ isn’t best", STORY, "13.Qa4"]);
});

test("plays what the engine expects when that's asked for, and says it in words", async () => {
  await open();
  await tryMove("a4", "c2");
  vi.useFakeTimers();

  await press("See what follows");
  expect(position()).toHaveAccessibleName("After 14.Qxc2");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  vi.useRealTimers();

  expect(position()).toHaveAccessibleName(/^After 14…/);
  expect(heading()).toEqual("Qxc2 works");
  expect(words()).toMatch(/^The engine expects 14…/);

  await press("See what follows");
  expect(heading()).toEqual("Qxc2 works");
  expect(position()).toHaveAccessibleName("After 14.Qxc2");
});

test("goes on from a better move that the page showed, and back to it", async () => {
  await open();
  await press("Show a better move");
  await press("First move");
  await press("Next move");
  expect(position()).toHaveAccessibleName("After 14.Qxc2");

  await tryMove("f6", "e4");
  expect(heading()).toMatch(/^What if 14….?Ne4\?$/);

  await press("First move");
  expect(heading()).toEqual("14.Qxc2");
  expect(position()).toHaveAccessibleName(/^After 13…/);
});

describe("when Stockfish can't be downloaded for the answer", () => {
  test("says so, asks again about the same move, and still leads back to the game", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    let isOffline = true;
    await open(PLAYER_WITH_WHITE, (fen) =>
      isOffline ? Promise.reject(new DownloadError("Failed to fetch")) : sayItIsLosing(fen),
    );
    await tryMove("a4", "c2");
    expect(heading()).toEqual("Couldn’t download Stockfish");
    expect(screen.getByRole("button", { name: WAY_BACK })).toBeVisible();
    expect(count("miss")).toBe(0);

    isOffline = false;
    await press("Try again");

    expect(heading()).toEqual("Qxc2 works");
    expect([count("startTry"), count("solveFirst")]).toEqual([1, 1]);
  });
});

describe("while the answer is on its way", () => {
  const others = () =>
    Array.from(document.querySelectorAll("button:not(.square)")).filter((button) => !button.closest("[hidden]"));

  test("does what each other button says, and stays there when the answer arrives", async () => {
    const held = holdAnswers();
    await open(PLAYER_WITH_WHITE, held.evaluate);
    await tryMove("a4", "c2");
    expect(heading()).toEqual("Checking 14.Qxc2…");
    const total = others().length;
    cleanup();

    const kept = [];
    for (let i = 0; i < total; i++) {
      const { evaluate, release } = holdAnswers();
      await open(PLAYER_WITH_WHITE, evaluate);
      await tryMove("a4", "c2");
      const button = others()[i];
      const name = button.getAttribute("aria-label") ?? button.textContent;
      await act(async () => fireEvent.click(button));
      const [title, shown] = [heading(), position().getAttribute("aria-label")];

      await release();

      const isAnswered = title === "Checking 14.Qxc2…";
      expect(heading(), name).toEqual(isAnswered ? "Qxc2 works" : title);
      expect(position(), name).toHaveAccessibleName(shown);
      if (isAnswered) kept.push(name);
      cleanup();
    }

    expect(total).toBeGreaterThan(8);
    expect(kept).toEqual(["Next move", "Last move", "Show all 20"]);
  });

  test("remembers what the player found, and not what they look at by then", async () => {
    const { evaluate, release } = holdAnswers();
    await open(PLAYER_WITH_WHITE, evaluate);
    await tryMove("a4", "c2");
    await press(/^11.Re1/);

    await release();

    expect(count("solveFirst")).toBe(1);
    expect(JSON.parse(localStorage.getItem("learned"))).toEqual([[expect.any(String), [26]]]);
  });

  test("takes another move, and shows each answer beside its own", async () => {
    const { evaluate, release } = holdAnswers();
    await open(PLAYER_WITH_WHITE, evaluate);
    await tryMove("a4", "a7");
    await tryMove("b8", "a7");
    expect(heading()).toMatch(/^Checking 14….?Kxa7…$/);

    await release();

    expect(heading()).toMatch(/^What if 14….?Kxa7\?$/);
    await press("Previous move");
    expect(heading()).toEqual("Qxa7+ works");
  });
});

test("goes back to where the page was after a second try with the same piece", async () => {
  await open();
  await tryMove("a4", "c2");
  await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));

  await tryMove("c2", "a7");
  expect(position()).toHaveAccessibleName("After 14.Qxa7+");
  await press(WAY_BACK);

  expect(position()).toHaveAccessibleName("After 14.Nb5");
});

test.each([
  ["a move is tried", () => tryMove("a4", "c2"), WAY_BACK],
  ["another key move shows", () => press("Previous move"), "Next move"],
  ["a better move shows", () => press("Show a better move"), WAY_BACK],
  ["the player looks for a better move", () => press("Try it yourself"), WAY_BACK],
])("keeps a note that's being written while %s", async (_, leave, back) => {
  localStorage.clear();
  await open();
  await press("No");
  const note = () => screen.getByRole("textbox");
  fireEvent.change(note(), { target: { value: "Why not Qxc2?" } });

  await leave();
  expect(screen.queryByRole("textbox")).toBeNull();
  await press(back);

  expect(note()).toHaveValue("Why not Qxc2?");
});

test("asks the engine about the position before the move only once", async () => {
  const engine = await open();
  await tryMove("a4", "c2");
  const asked = engine.evaluate.mock.calls.length;
  await press(WAY_BACK);

  await tryMove("a4", "a7");

  expect(engine.evaluate.mock.calls.length - asked).toBeLessThan(asked);
});

test("says when the engine would play the same move", async () => {
  await open();
  await press("First move");
  const engineChoice = "What if 1.a3?";

  await tryMove("a2", "a3");
  expect(heading()).toEqual(engineChoice);
  expect(words()).toMatch(/^That’s the engine’s choice too\. Their best answer is 1…/);

  await press("Back to the start");
  await tryMove("e2", "e4");
  expect(words()).toMatch(/^Their best answer is 1…/);
});

test("tells a screen reader which piece is picked, and lets go of it with Escape", async () => {
  await open();
  const square = screen.getByRole("button", { name: /^a4\b/ });
  expect(square).not.toHaveAttribute("aria-pressed");

  await act(async () => fireEvent.click(square));
  expect(square).toHaveAttribute("aria-pressed", "true");
  await act(async () => fireEvent.keyDown(square, { key: "Escape" }));

  expect(square).not.toHaveAttribute("aria-pressed");
  expect(document.querySelectorAll(".target")).toHaveLength(0);
});

test("goes back to the game with the keyboard on the board", async () => {
  await open();
  await tryMove("a4", "c2");
  screen.getByRole("button", { name: WAY_BACK }).focus();

  await press(WAY_BACK);

  expect(document.activeElement).toHaveAccessibleName(/^c2\b/);
  expect(count("leaveTry")).toBe(1);
});

test("takes the keyboard to the square that a picked piece stands on, and back with Escape", async () => {
  await open();
  await tryMove("a4", "a7");
  await new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS));

  await press(/^a7\b/);
  expect(document.activeElement).toHaveAccessibleName(/^a4, queen/);
  expect(document.activeElement).toHaveAttribute("aria-pressed", "true");

  await act(async () => fireEvent.keyDown(document.activeElement, { key: "Escape" }));
  expect(position()).toHaveAccessibleName("After 14.Qxa7+");
  expect(document.activeElement).toHaveAccessibleName(/^a7, queen/);
});

test("moves between squares with the arrow keys, and steps through the game only from elsewhere", async () => {
  await open();
  const square = screen.getByRole("button", { name: /^a4\b/ });
  act(() => square.focus());

  await act(async () => fireEvent.keyDown(square, { key: "ArrowRight" }));
  expect(document.activeElement).toHaveAccessibleName(/^b4\b/);
  expect(position()).toHaveAccessibleName("After 14.Nb5");

  await act(async () => fireEvent.keyDown(document.body, { key: "ArrowRight" }));
  expect(position()).not.toHaveAccessibleName("After 14.Nb5");
});

test("shows no clocks beside a move that was never played", async () => {
  await open();
  const clocks = () => document.querySelectorAll(".player__clock").length;
  expect(clocks()).toBe(2);

  await tryMove("a4", "c2");

  expect(clocks()).toBe(0);
});

describe("pressing twice", () => {
  beforeEach(measureBoards);

  test("on the square that a piece goes to keeps the move, and later picks that piece again", async () => {
    await open();
    const mouse = pointerOn(board());
    await mouse.press("a4");
    vi.useFakeTimers();
    await mouse.press("c2");
    await mouse.press("c2");
    expect(position()).toHaveAccessibleName("After 14.Qxc2");

    await act(() => vi.advanceTimersByTimeAsync(600));
    await mouse.press("c2");
    vi.useRealTimers();

    expect(position()).toHaveAccessibleName(/^After 13…/);
    expect(document.querySelector(".square--picked")).toHaveAccessibleName("a4, queen, White");
  });

  test("on a piece puts it back", async () => {
    await open();
    const mouse = pointerOn(board());
    await mouse.press("c2");
    expect(document.querySelectorAll(".target")).not.toHaveLength(0);

    await mouse.press("c2");

    expect(document.querySelectorAll(".target")).toHaveLength(0);
    expect(heading()).toEqual(STORY);
  });
});

test("a finger has to tap a piece before it can drag it", async () => {
  measureBoards();
  await open();
  const finger = pointerOn(board(), { pointerType: "touch" });
  await finger.drag("a4", "c2");
  expect(heading()).toEqual(STORY);

  await finger.press("a4");
  await finger.drag("a4", "c2");

  expect(heading()).toEqual("Qxc2 works");
});

test("a finger drags at once while the page asks for a move", async () => {
  measureBoards();
  await open();
  await press("Try it yourself");

  await pointerOn(board(), { pointerType: "touch" }).drag("a4", "c2");

  expect(heading()).toEqual("Qxc2 works");
});

describe("for a player under 1000", () => {
  test("uses words instead of numbers", async () => {
    await open(PLAYER_UNDER_1000, say({ cp: 0 }));
    await press("First move");
    await tryMove("e2", "e4");

    expect(heading()).toEqual("What if 1.e4?");
    expect(swing()).toEqual("Even");
    expect(document.querySelector(".card")).not.toHaveTextContent("%");
  });

  test("says that a mate ends the game, and has nothing to play after it", async () => {
    await open(PLAYER_UNDER_1000, say({ cp: 0 }));
    await press("Last move");
    await tryMove("e8", "e8");

    expect(heading()).toEqual("What if 31.Qe8#?");
    expect(words()).toEqual("That ends the game.");
    expect(screen.queryByRole("button", { name: "See what follows" })).toBeNull();
  });
});

test("says when a move allows a mate", async () => {
  const even = say({ cp: 0 });
  const matesIn2 = say({ mate: 2 });
  await open(PLAYER_WITH_WHITE, (fen) => (fen.includes(" b ") ? matesIn2(fen) : even(fen)));

  await tryMove("a4", "c2");

  expect(words()).toMatch(/^14\.Qxc2 allows a forced mate in 2, starting with 14…/);
  expect(document.querySelector(".card__swing .bad")).toHaveTextContent("92% to 2%");
});
