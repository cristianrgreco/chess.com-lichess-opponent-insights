import { act, render, renderHook } from "@testing-library/react";
import { useState } from "react";
import { DownloadError } from "@/engine/download.js";
import { judgedTry, triedShown } from "@/game/what-if.js";
import { usePracticeSession } from "@/hooks/usePracticeSession.js";
import { useTries } from "@/hooks/useTries.js";
import { countUse, reportError } from "@/usage/usage.js";
import { askQuiz } from "./support/answered.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/usage/usage.js", () => ({ countUse: vi.fn(), reportError: vi.fn() }));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const GAME = { side: "white", colour: "w", positions: [START], moves: [] };
const QUIZ = { ply: 0, fen: START, line: [], answer: "d4", top: 55, wins: { kind: "better" } };
const GOOD_MOVE = { cp: -20 };
const BAD_MOVE = { cp: 500 };

const counted = (name) => countUse.mock.calls.filter(([used]) => used === name).length;

test("counts one try for a puzzle that the page opens on, however often it's drawn", () => {
  const { rerender } = renderHook(
    ({ isActive }) => useTries({ game: GAME, view: askQuiz({ ...QUIZ }), setView: () => {}, isActive }),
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
  let tries;
  let answer;
  let evaluate;

  const nameOf = ({ hasMissed, wasShown }) => (wasShown ? "shown" : hasMissed ? "later" : "first");

  function Puzzle({ engine, quiz, onSolved }) {
    const [view, setView] = useState(() => askQuiz(quiz));
    tries = useTries({ engine, game: GAME, view, setView, isActive: true, onTry: () => {}, onSolved });
    if (view.mode === "try") return "waiting";
    const verdict = judgedTry(view);
    const { status, problem } = triedShown(view).answer;
    return verdict ? (verdict.attempt.isGood ? "good" : "bad") : [status, problem].join(" ");
  }

  function Practice({ engine }) {
    const practice = usePracticeSession({ pattern: null, site: null, speed: null }, puzzles);
    const { current, record } = practice;
    session = practice;
    return (
      current && (
        <Puzzle
          key={current.key}
          engine={engine}
          quiz={current.quiz}
          onSolved={(progress) => record(nameOf(progress))}
        />
      )
    );
  }

  function play(from, to) {
    answer = Promise.withResolvers();
    for (const square of [from, to]) {
      act(() => {
        tries.pick(square);
      });
    }
  }

  function playFirstMove() {
    evaluate = vi.fn(async (fen) => ({ ...(await sayItIsLosing(fen)), ...(await answer.promise) }));
    const { container } = render(<Practice engine={{ evaluate }} />);
    play("e2", "e4");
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

    expect(container).toHaveTextContent("good");
    expect(session.done).toEqual([{ key: "first", result: "first" }]);
    expect(counted("solveFirst")).toEqual(1);
  });

  test("records a good move after a wrong one as found later, once, however much is tried after it", async () => {
    const container = playFirstMove();
    await act(async () => answer.resolve(BAD_MOVE));
    expect(container).toHaveTextContent("bad");
    expect(session.done).toEqual([]);

    for (const [from, to] of [
      ["d2", "d4"],
      ["c2", "c4"],
    ]) {
      play(from, to);
      await act(async () => answer.resolve(GOOD_MOVE));
      expect(container).toHaveTextContent("good");
    }

    expect(session.done).toEqual([{ key: "first", result: "later" }]);
    expect(["startTry", "miss", "solveFirst", "solveLater"].map(counted)).toEqual([1, 1, 0, 1]);
    expect(counted("tryAnyMove")).toEqual(0);
  });

  test("judges the same move when asked again after Stockfish couldn't be downloaded", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    const container = playFirstMove();
    const failure = new DownloadError("Failed to fetch");
    await act(async () => answer.reject(failure));
    expect(container).toHaveTextContent("failed download");
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(counted("miss")).toEqual(0);

    answer = Promise.withResolvers();
    act(() => {
      tries.askAgain();
    });
    expect(container).toHaveTextContent("checking");
    await act(async () => answer.resolve(GOOD_MOVE));

    expect(container).toHaveTextContent("good");
    expect(session.done).toEqual([{ key: "first", result: "first" }]);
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
