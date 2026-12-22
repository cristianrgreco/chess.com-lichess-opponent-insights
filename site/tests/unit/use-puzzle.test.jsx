import { act, render, renderHook } from "@testing-library/react";
import { useState } from "react";
import { startPuzzle } from "@/game/puzzle.js";
import { usePracticeSession } from "@/hooks/usePracticeSession.js";
import { usePuzzle } from "@/hooks/usePuzzle.js";
import { countUse } from "@/usage/usage.js";

vi.mock("@/usage/usage.js", () => ({ countUse: vi.fn() }));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const GAME = { positions: [START], moves: [] };
const QUIZ = { ply: 0, fen: START, line: [], answer: "d4", top: 55, wins: { kind: "better" } };
const GOOD_MOVE = { cp: -20, mate: null, pv: ["e7e5"] };

const counted = (name) => countUse.mock.calls.filter(([used]) => used === name).length;

test("counts one try for a puzzle that the page opens on, however often it's drawn", () => {
  const { rerender } = renderHook(
    ({ isActive }) =>
      usePuzzle({ game: GAME, view: startPuzzle({ ...QUIZ }), setView: () => {}, isActive, onSolved: () => {} }),
    { initialProps: { isActive: true } },
  );
  rerender({ isActive: true });
  rerender({ isActive: true });
  expect(counted("startTry")).toEqual(1);

  rerender({ isActive: false });
  rerender({ isActive: true });
  expect(counted("startTry")).toEqual(2);
});

describe("replaying mistakes", () => {
  const puzzles = ["first", "second"].map((key) => ({ key, quiz: QUIZ, game: GAME }));
  let session;
  let puzzle;
  let answer;

  function Puzzle({ engine, quiz, onSolved }) {
    const [view, setView] = useState(() => startPuzzle(quiz));
    puzzle = usePuzzle({ engine, game: GAME, view, setView, isActive: true, onSolved });
    return view.attempt?.status ?? "waiting";
  }

  function Practice({ engine }) {
    const practice = usePracticeSession(null, puzzles);
    const { current, record } = practice;
    session = practice;
    return current && <Puzzle key={current.key} engine={engine} quiz={current.quiz} onSolved={() => record("first")} />;
  }

  function playFirstMove() {
    answer = Promise.withResolvers();
    const { container } = render(<Practice engine={{ evaluate: () => answer.promise }} />);
    for (const square of ["e2", "e4"]) {
      act(() => {
        puzzle.pick(square);
      });
    }
    expect(container).toHaveTextContent("checking");
    return container;
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  test("records a move that turns out to be good", async () => {
    const container = playFirstMove();

    await act(async () => answer.resolve(GOOD_MOVE));

    expect(container).toHaveTextContent("judged");
    expect(session.done).toEqual([{ key: "first", result: "first" }]);
    expect(counted("solveFirst")).toEqual(1);
  });

  test("leaves a skipped puzzle behind, even if the move being checked was good", async () => {
    playFirstMove();
    act(() => session.skip());

    await act(async () => answer.resolve(GOOD_MOVE));

    expect(session.current.key).toEqual("second");
    expect(session.done).toEqual([{ key: "first", result: "shown" }]);
    expect(counted("solveFirst")).toEqual(0);
  });
});
