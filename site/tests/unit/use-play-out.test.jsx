import { act, renderHook } from "@testing-library/react";
import { usePlayOut } from "@/hooks/usePlayOut.js";
import { goalOf } from "@/library/play-out.js";
import { fenOf } from "./support/fen-of.js";

const MATE_IN_ONE = "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1";
const CAN_STALEMATE = "7k/8/5K2/5Q2/8/8/8/8 w - - 0 1";
const ANSWER = { cp: 0, mate: null, pv: ["g8f8"] };

const positionAt = (fen, part = "endgame", before = 60) => ({
  key: fen,
  part,
  before,
  ply: 0,
  goal: goalOf({ part, before }),
  game: { site: "chesscom", side: "white", positions: [fen], moves: [] },
});

function play(position, engine = {}) {
  const props = { position, rating: 1400, engine, canStart: true, isPlaying: true, onStart: vi.fn() };
  return renderHook((changes) => usePlayOut({ ...props, ...changes }), { initialProps: {} });
}

const move = ({ result }, from, to) => {
  act(() => result.current.board.onPick(from));
  act(() => result.current.board.onPick(to));
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("ends at 100% with a mate on the first move", () => {
  const hook = play(positionAt(MATE_IN_ONE));
  move(hook, "d1", "d8");
  expect(hook.result.current).toMatchObject({ end: "mate", isGood: true, chance: 100, line: [60, 100] });
});

test("ends at 50% when the player's own move stalemates, which only a goal of holding allows", () => {
  const hold = play(positionAt(CAN_STALEMATE));
  move(hold, "f5", "g6");
  expect(hold.result.current).toMatchObject({ end: "reached", isGood: true, chance: 50, line: [60, 50] });

  const win = play(positionAt(CAN_STALEMATE, "endgame", 95));
  move(win, "f5", "g6");
  expect(win.result.current).toMatchObject({ end: "drawn", isGood: false, chance: 50 });
});

test("ignores the computer's answer to a move that was taken back", async () => {
  const engine = { rank: vi.fn(async () => [ANSWER]), evaluate: vi.fn(async () => ANSWER) };
  const hook = play(positionAt(MATE_IN_ONE), engine);
  move(hook, "f2", "f3");
  expect(hook.result.current.moves).toEqual(1);

  act(() => hook.result.current.takeBack());
  await act(() => vi.advanceTimersByTimeAsync(2000));

  expect(engine.rank).toHaveBeenCalledTimes(1);
  expect(hook.result.current).toMatchObject({ moves: 0, ply: 0, answered: null, board: { fen: MATE_IN_ONE } });
});

test("shows no better move for a position that the player has already moved on from", async () => {
  let answer;
  const engine = { rank: () => new Promise(() => {}), evaluate: () => new Promise((resolve) => (answer = resolve)) };
  const hook = play(positionAt(MATE_IN_ONE), engine);
  move(hook, "f2", "f3");
  act(() => void hook.result.current.showBetter());
  const answerHint = answer;
  move(hook, "g2", "g3");
  await act(async () => answerHint({ pv: ["d1d8"] }));
  expect(hook.result.current).toMatchObject({ moves: 1, hint: null, board: { arrows: [] } });
});

test("starts from the beginning after the player has left it", () => {
  const waiting = { rank: () => new Promise(() => {}), evaluate: () => new Promise(() => {}) };
  const hook = play(positionAt(MATE_IN_ONE), waiting);
  move(hook, "f2", "f3");
  hook.rerender({ isPlaying: false });
  expect(hook.result.current).toMatchObject({ moves: 0, board: { fen: MATE_IN_ONE } });
});

test("leaves no better move on the board after the player has left it", async () => {
  const engine = { rank: () => new Promise(() => {}), evaluate: async () => ({ cp: 0, mate: null, pv: ["d1d8"] }) };
  const hook = play(positionAt(MATE_IN_ONE), engine);
  move(hook, "f2", "f3");
  await act(async () => hook.result.current.showBetter());
  expect(hook.result.current).toMatchObject({ takenBack: 1, board: { arrows: [{ uci: "d1d8" }] } });

  hook.rerender({ isPlaying: false });
  expect(hook.result.current).toMatchObject({ takenBack: 0, hint: null, board: { arrows: [] } });
});

test("ends in a draw when the same position comes up for the third time", async () => {
  const answers = ["g8f8", "f8g8"];
  const engine = {
    evaluate: async () => ({ cp: 0, mate: null, pv: ["g8f8"] }),
    rank: async (asked) => [{ cp: 0, mate: null, pv: [fenOf(asked).includes("5k2") ? answers[1] : answers[0]] }],
  };
  const hook = play(positionAt(MATE_IN_ONE, "endgame", 50), engine);
  for (const [from, to] of [
    ["g1", "f1"],
    ["f1", "g1"],
    ["g1", "f1"],
    ["f1", "g1"],
  ]) {
    expect(hook.result.current.end).toBeNull();
    move(hook, from, to);
    await act(() => vi.advanceTimersByTimeAsync(2000));
  }
  expect(hook.result.current).toMatchObject({ end: "reached", chance: 50, moves: 4 });
});
