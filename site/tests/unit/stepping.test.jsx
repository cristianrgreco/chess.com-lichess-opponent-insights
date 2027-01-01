import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { Chess } from "chess.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { useSettled } from "@/hooks/useSettled.js";
import { TextContext } from "@/hooks/useText.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { createText } from "@/text/index.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn(), reportError: vi.fn() }));

const PLAYER = "chesscom-031";
const MISSED_A_PAWN = 20;
const ANSWERED_WELL = 16;
const FOUND_THE_ANSWER = 17;
const LOST_THE_QUEEN = 24;
const FEW_AVOID_IT = /Only\s2\sin\s10/;
const heading = () => document.querySelector(".card h2").textContent;
const words = () => document.querySelector(".card__text").textContent;
const buttons = () =>
  within(document.querySelector(".card"))
    .getAllByRole("button")
    .map((button) => button.textContent);
const stepTo = (ply) =>
  act(async () =>
    fireEvent.change(screen.getByRole("slider", { name: "Your chances" }), { target: { value: ply + 1 } }),
  );

async function open(id, { leaveOut = () => false, change = (moment) => moment, evaluate } = {}) {
  const { game, analysis } = await analyseRecorded(id);
  const recorded = recordedEngine(game);
  const engine = {
    evaluate: vi.fn(evaluate ?? ((fen, nodes) => recorded.evaluate(fen, nodes).catch(() => sayItIsLosing(fen)))),
    stop: vi.fn(),
  };
  createBrowserEngine.mockReturnValue(engine);
  const moments = analysis.moments.filter((moment) => !leaveOut(moment)).map(change);
  renderInEnglish(<GameView game={game} analysis={{ ...analysis, moments }} line={null} />);
  return { game, analysis, engine };
}

const withoutThePawn = { leaveOut: ({ ply }) => ply === MISSED_A_PAWN };
const withoutBothSlips = { leaveOut: ({ ply }) => [MISSED_A_PAWN - 1, MISSED_A_PAWN].includes(ply) };

test("names an ordinary move without judging it", async () => {
  await open(PLAYER);

  await stepTo(0);

  expect(heading()).toMatch(/^1\./);
  expect(heading()).not.toMatch(/was/);
  expect(words()).toBe(heading());
  expect(buttons()).toEqual(["Back to 14.Nb5"]);
});

test("says why a slip that isn't a key move was one, and shows the better move without asking for it", async () => {
  await open(PLAYER, withoutThePawn);

  await stepTo(MISSED_A_PAWN);

  expect(heading()).toBe("11.Re1 was a slip");
  expect(words()).toMatch(/wins a pawn/);
  expect(buttons()).toEqual(["Show a better move", "Back to 14.Nb5"]);
});

describe("a move tried where a slip that isn't a key move was played", () => {
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  const board = () => screen.getByRole("group", { name: /^After / });

  test.each([
    ["it", withoutThePawn],
    ["it and the opponent's slip before it", withoutBothSlips],
  ])("gets the same answer before and after it, without %s among the key moves", async (_, options) => {
    await open(PLAYER, options);
    const answers = [];
    for (const ply of [MISSED_A_PAWN, MISSED_A_PAWN - 1]) {
      await stepTo(ply);
      await press(/^a2\b/);
      await press(/^a3\b/);
      answers.push([heading(), ...buttons().slice(0, -1)]);
    }

    expect(answers[0][0]).toBe("a3 works");
    expect(answers[1]).toEqual(answers[0]);
  });

  test("gets that answer too when Stockfish hasn't explained the slip yet", async () => {
    const { game, analysis } = await analyseRecorded(PLAYER);
    const recorded = recordedEngine(game);
    const isSlip = (fen) => [20, 21].some((ply) => fen === game.positions[ply]);
    let release;
    const held = new Promise((resolve) => (release = resolve));
    const answer = (fen, nodes) => recorded.evaluate(fen, nodes).catch(() => sayItIsLosing(fen));
    await open(PLAYER, {
      ...withoutBothSlips,
      evaluate: (fen, nodes) => (isSlip(fen) ? held.then(() => answer(fen, nodes)) : answer(fen, nodes)),
    });
    expect(analysis.moments.some(({ ply }) => ply === MISSED_A_PAWN)).toBe(true);
    await stepTo(MISSED_A_PAWN - 1);
    await press(/^a2\b/);
    await press(/^a3\b/);
    expect(heading()).toMatch(/^Checking/);
    expect(countUse.mock.calls.flat()).not.toContain("tryAnyMove");

    await act(async () => release());

    await waitFor(() => expect(heading()).toBe("a3 works"));
    expect(countUse.mock.calls.flat()).toEqual(expect.arrayContaining(["startOnBoard", "startTry", "solveFirst"]));
    expect(countUse.mock.calls.flat()).not.toContain("tryAnyMove");
  });

  test("keeps the question when the answer fails, and shows the better move from there", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    const { game } = await analyseRecorded(PLAYER);
    const recorded = recordedEngine(game);
    const answer = (fen, nodes) => recorded.evaluate(fen, nodes).catch(() => sayItIsLosing(fen));
    const isSlip = (fen) => [20, 21].some((ply) => fen === game.positions[ply]);
    let release;
    const held = new Promise((resolve) => (release = resolve));
    let hasFailed = false;
    const tried = new Chess(game.positions[MISSED_A_PAWN]);
    tried.move("a3");
    const afterTheTry = tried.fen();
    await open(PLAYER, {
      ...withoutBothSlips,
      evaluate: async (fen, nodes) => {
        if (isSlip(fen)) await held;
        if (!hasFailed && fen === afterTheTry) {
          hasFailed = true;
          throw new DownloadError("Failed to fetch");
        }
        return answer(fen, nodes);
      },
    });
    await stepTo(MISSED_A_PAWN - 1);
    await press(/^a2\b/);
    await press(/^a3\b/);
    await act(async () => release());
    await waitFor(() => expect(buttons()).toContain("Try again"));

    await press("Try again");

    await waitFor(() => expect(heading()).toBe("a3 works"));
  });

  test("leads back to where it was tried, without giving the slip away", async () => {
    await open(PLAYER, { leaveOut: ({ ply }) => ply === LOST_THE_QUEEN });
    await stepTo(LOST_THE_QUEEN - 1);
    const [before, card] = [board().getAttribute("aria-label"), words()];
    await press(/^a2\b/);
    await press(/^a3\b/);

    await press(/^Back to/);

    expect(board()).toHaveAccessibleName(before);
    expect(words()).toBe(card);
  });
});

describe("where the opponent's slip was followed by the player's own", () => {
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  const THEIR_SLIP = 23;

  test.each([
    ["their slip", THEIR_SLIP],
    ["the player's", THEIR_SLIP + 1],
  ])("the move from the game isn't good, tried from %s", async (_, ply) => {
    const { game } = await open("chesscom-035");
    const { uci } = game.moves[THEIR_SLIP + 1];
    const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)];
    await stepTo(ply);
    await press(new RegExp(`^${ply === THEIR_SLIP ? from : to}\\b`));
    await press(new RegExp(`^${to}\\b`));

    expect(heading()).toBe("Qg3 isn’t best");
  });
});

describe("the check", () => {
  const checkIn = (selector) => within(document.querySelector(selector)).queryByRole("img", { name: "Good move" });

  test("says that a move was good when its heading doesn't, to a screen reader too", async () => {
    await open("chesscom-053");

    await stepTo(FOUND_THE_ANSWER);

    expect(heading()).toBe("9…\u2060Bxc3+");
    expect(checkIn(".card h2")).toBeVisible();
  });

  test("marks what the player found in the list, and is silent beside 'Your best move'", async () => {
    await open("chesscom-106");
    expect(checkIn(".moment--found")).toBeVisible();
    cleanup();
    await open("chesscom-053");

    expect(heading()).toMatch(/^Your best move/);
    for (const place of [".card h2", ".moment--found"]) {
      expect(document.querySelector(`${place} .sign`)).toHaveAttribute("aria-hidden", "true");
    }
  });

  test("has no cross for a slip, which the words call one", async () => {
    await open(PLAYER, withoutThePawn);

    await stepTo(MISSED_A_PAWN);

    expect(heading()).toBe("11.Re1 was a slip");
    expect(document.querySelectorAll(".card h2 .sign, .moment .sign.bad")).toHaveLength(0);
  });
});

describe("when a move has been tried, still has what it said before", () => {
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));

  test("about the opponent's slip that the player had stepped to", async () => {
    await open("chesscom-053");
    await stepTo(ANSWERED_WELL);
    const before = words();
    expect(heading()).toBe("Their 9.Qf3 was a slip");

    await press(/^b8\b/);
    expect(words()).toBe(before);
    await press(/^c6\b/);
    expect(heading()).toBe("What if 9…\u2060Nc6?");
    await press(/^Back to ?9/);

    expect(words()).toBe(before);
  });

  test.each([["straight away"], ["in the puzzle"]])("about how few avoid the mistake, tried %s", async (how) => {
    const { analysis } = await open(PLAYER, { change: (moment) => ({ ...moment, avoiding: 2 }) });
    const chosen = analysis.moments.find(({ ply, mine, isTurn }) => ply === MISSED_A_PAWN && mine && !isTurn);
    expect(chosen).toBeDefined();
    await press(/^11\.Re1/);
    expect(words()).toMatch(FEW_AVOID_IT);

    if (how === "in the puzzle") await press("Try it yourself");
    await press(/^a2\b/);
    await press(/^a3\b/);
    expect(words()).not.toMatch(FEW_AVOID_IT);
    await press(/^Back to ?11/);

    expect(words()).toMatch(FEW_AVOID_IT);
  });
});

test("has the next two moves explained before the player gets there", async () => {
  const { game, engine } = await open(PLAYER, withoutThePawn);

  await stepTo(MISSED_A_PAWN - 2);

  expect(engine.evaluate.mock.calls.map(([fen]) => fen)).toContain(game.positions[MISSED_A_PAWN]);
});

test("offers to try again when Stockfish can't be downloaded for a move", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  let isOffline = true;
  await open(PLAYER, {
    ...withoutThePawn,
    evaluate: async (fen) => {
      if (isOffline) throw new DownloadError("Failed to fetch");
      return sayItIsLosing(fen);
    },
  });
  await stepTo(MISSED_A_PAWN);
  expect(heading()).toMatch(/Couldn’t download Stockfish/);

  isOffline = false;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Try again" })));

  expect(heading()).toMatch(/^11\.Re1/);
});

describe("when an explanation fails after the player has done something else", () => {
  const SLIP = 23;
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  const openHeld = async () => {
    vi.spyOn(console, "error").mockReturnValue();
    const waiting = [];
    const { game } = await open("chesscom-001", {
      evaluate: (fen) => new Promise((resolve, reject) => waiting.push({ fen, resolve, reject })),
    });
    const holdBack = (ply) => {
      const at = waiting.findIndex(({ fen }) => fen === game.positions[ply + 1]);
      return waiting.splice(at, 1)[0];
    };
    const settle = (how) =>
      act(async () => {
        while (waiting.length > 0) {
          how(waiting.shift());
          await new Promise((resolve) => setTimeout(resolve));
        }
      });
    const fail = ({ reject }) => reject(new DownloadError("Failed to fetch"));
    const answer = ({ fen, resolve }) => resolve(sayItIsLosing(fen));
    return { holdBack, settle, fail, answer };
  };
  const expectAnotherTry = () => {
    expect(words()).not.toMatch(/Checking/);
    expect(buttons()).toContain("Try again");
  };

  test("the card says so when a piece was picked up meanwhile", async () => {
    const { settle, fail } = await openHeld();
    await stepTo(SLIP);
    expect(words()).toMatch(/Checking/);
    await press(/^b5\b/);
    await settle(fail);
    expectAnotherTry();
  });

  test("the card says so at the move that the player has stepped on to", async () => {
    const { settle, fail } = await openHeld();
    await stepTo(SLIP - 1);
    await stepTo(SLIP);
    await settle(fail);
    expectAnotherTry();
  });

  test("the card says so at a slip that a tried move had asked about", async () => {
    const { holdBack, settle, fail, answer } = await openHeld();
    await stepTo(SLIP - 1);
    await press(/^e8\b/);
    await press(/^f8\b/);
    await press("Previous move");
    await stepTo(SLIP);
    const last = holdBack(SLIP);
    await settle(answer);
    await act(async () => fail(last));
    expectAnotherTry();
  });
});

test("counts a try on the board once as started, however often the player goes back while it's being checked", async () => {
  const press = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
  const { game } = await analyseRecorded(PLAYER);
  const recorded = recordedEngine(game);
  const answer = (fen, nodes) => recorded.evaluate(fen, nodes).catch(() => sayItIsLosing(fen));
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const isSlip = (fen) => [20, 21].some((ply) => fen === game.positions[ply]);
  await open(PLAYER, {
    ...withoutBothSlips,
    evaluate: (fen, nodes) => (isSlip(fen) ? held.then(() => answer(fen, nodes)) : answer(fen, nodes)),
  });
  await stepTo(MISSED_A_PAWN - 1);
  for (const to of [/^a3\b/, /^a4\b/]) {
    await press(/^a2\b/);
    await press(to);
    await press("Previous move");
  }

  await act(async () => release());

  await waitFor(() => expect(countUse).toHaveBeenCalledWith("startOnBoard"));
  const count = (name) => countUse.mock.calls.filter(([use]) => use === name).length;
  expect([count("startOnBoard"), count("startTry")]).toEqual([1, 1]);
});

test("talks about the opponent's move when the player steps onto it, and not about the answer that follows", async () => {
  await open("chesscom-053");

  await stepTo(ANSWERED_WELL);

  expect(heading()).toBe("Their 9.Qf3 was a slip");
  expect(words()).toMatch(/Your best answer was 9…\u2060Bxc3/);
});

test("does the same in a game that the player lost", async () => {
  await open("chesscom-009");

  await stepTo(3);

  expect(heading()).toMatch(/^Their 2….?g6 was a slip$/);
  expect(words()).not.toMatch(/You found the best answer/);
});

describe("how few avoid a mistake", () => {
  const FEW = /Only 2.in.10 players/;
  const tip = () => document.querySelector(".advice p").textContent;
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
  afterEach(() => vi.useRealTimers());

  async function openBeforeItIsKnown(props) {
    createBrowserEngine.mockReturnValue({ evaluate: () => new Promise(() => {}), stop: vi.fn() });
    const { game, analysis } = await analyseRecorded("chesscom-034");
    const pageOf = (language, avoiding) => (
      <TextContext value={createText(language)}>
        <GameView
          game={game}
          analysis={{ ...analysis, moments: analysis.moments.map((moment) => ({ ...moment, avoiding })) }}
          line={null}
          {...props}
        />
      </TextContext>
    );
    const { rerender } = render(pageOf("en", null));
    return (language, avoiding) => act(async () => rerender(pageOf(language, avoiding)));
  }

  test("isn't added to a move that the card's link opened, because the buttons below it would move", async () => {
    const say = await openBeforeItIsKnown({ isFromCard: true, focus: 32 });
    const atFirst = words();

    await say("en", 2);

    expect(words()).toBe(atFirst);
    expect(atFirst).not.toMatch(FEW);
  });

  test("is added to the tip while it's new", async () => {
    const say = await openBeforeItIsKnown();
    wait(2000);

    await say("en", 2);

    expect(tip()).toMatch(FEW);
  });

  test("isn't added to a tip that the player may have read, which still follows the language", async () => {
    const say = await openBeforeItIsKnown();
    wait(4000);

    await say("en", 2);
    expect(tip()).not.toMatch(FEW);

    await say("ru", 2);
    expect(tip()).toMatch(/[а-я]/);
  });
});

describe("a tip", () => {
  const settle = (ms) => act(() => vi.advanceTimersByTime(ms));
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const start = (value) =>
    renderHook(({ value, language }) => useSettled(value, language), { initialProps: { value, language: "en" } });

  test("can get longer while the player can't have read it yet, and then stays", () => {
    const { result, rerender } = start(null);
    settle(10_000);
    rerender({ value: "Look twice.", language: "en" });
    settle(2000);
    rerender({ value: "Look twice. Few avoid this.", language: "en" });
    expect(result.current).toBe("Look twice. Few avoid this.");

    settle(2000);
    rerender({ value: "Something else.", language: "en" });

    expect(result.current).toBe("Look twice. Few avoid this.");
  });

  test("still changes with the language", () => {
    const { result, rerender } = start("Look twice.");
    settle(5000);

    rerender({ value: "Посмотрите дважды.", language: "ru" });

    expect(result.current).toBe("Посмотрите дважды.");
  });
});
