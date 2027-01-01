import { act, render, renderHook } from "@testing-library/react";
import { download, DownloadError } from "@/engine/download.js";
import { judgedTry, triedShown, walkTo } from "@/game/what-if.js";
import { usePracticeSession } from "@/hooks/usePracticeSession.js";
import { useTries } from "@/hooks/useTries.js";
import { useView } from "@/hooks/useView.js";
import { countUse, reportAnswer, reportError } from "@/usage/usage.js";
import { askQuiz } from "./support/answered.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/usage/usage.js", () => ({ countUse: vi.fn(), reportAnswer: vi.fn(), reportError: vi.fn() }));

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const GAME = { side: "white", colour: "w", positions: [START], moves: [] };
const QUIZ = { ply: 0, fen: START, line: [], answer: "d4", top: 55, wins: { kind: "better" } };
const GOOD_MOVE = { cp: -20 };
const BAD_MOVE = { cp: 500 };

const counted = (name) => countUse.mock.calls.filter(([used]) => used === name).length;

test("counts one try for a puzzle that the page opens on, however often it's drawn", () => {
  const { rerender } = renderHook(
    ({ isActive }) => useTries({ ...useView(() => askQuiz({ ...QUIZ })), game: GAME, isActive }),
    { initialProps: { isActive: true } },
  );
  rerender({ isActive: true });
  rerender({ isActive: true });
  expect(counted("startTry")).toEqual(1);

  rerender({ isActive: false });
  rerender({ isActive: true });
  expect(counted("startTry")).toEqual(1);
});

describe("replaying mistakes", () => {
  const puzzles = ["first", "second"].map((key) => ({ key, quiz: QUIZ, game: GAME }));
  let session;
  let tries;
  let answer;
  let evaluate;

  function Puzzle({ engine, quiz, onSolved }) {
    const shown = useView(() => askQuiz(quiz));
    const { view, setView } = shown;
    tries = {
      ...useTries({ ...shown, engine, game: GAME, isActive: true, onTry: () => {}, onSolved }),
      stepBack: () => setView(walkTo(view, 0)),
    };
    if (view.mode === "try") return "waiting";
    const verdict = judgedTry(view);
    const { status, problem } = triedShown(view).answer;
    return verdict ? (verdict.attempt.isGood ? "good" : "bad") : [status, problem].join(" ");
  }

  function Practice({ engine }) {
    const practice = usePracticeSession({ pattern: null, site: null, speed: null }, puzzles);
    const { current, record } = practice;
    session = practice;
    return current && <Puzzle key={current.key} engine={engine} quiz={current.quiz} onSolved={record} />;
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

  test("doesn't record a move as found first when another one was played before it", async () => {
    const container = playFirstMove();

    play("d2", "d4");
    await act(async () => answer.resolve(GOOD_MOVE));

    expect(container).toHaveTextContent("good");
    expect(session.done).toEqual([{ key: "first", result: "later" }]);
  });

  test("judges a move whose answer comes while another piece is picked up", async () => {
    const container = playFirstMove();
    act(() => {
      tries.pick("c2");
    });

    await act(async () => answer.resolve(BAD_MOVE));
    expect(counted("miss")).toEqual(1);
    act(() => {
      tries.pick("c2");
    });

    expect(container).toHaveTextContent("bad");
  });

  test("shows an answer that came just before the player picked up another piece", async () => {
    const container = playFirstMove();

    await act(async () => {
      answer.resolve(BAD_MOVE);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(container).toHaveTextContent("checking");
      tries.pick("c2");
    });

    act(() => {
      tries.pick("c2");
    });
    expect(container).toHaveTextContent("bad");
  });

  test.each([
    ["a good move", GOOD_MOVE, [{ key: "first", result: "first" }], "solveFirst"],
    ["a wrong move", BAD_MOVE, [], "miss"],
  ])("judges %s even if the player has played on before its answer", async (_, score, done, name) => {
    playFirstMove();
    play("e7", "e5");

    await act(async () => answer.resolve(score));

    expect(session.done).toEqual(done);
    expect(["solveFirst", "solveLater", "miss", "tryAnyMove"].filter((use) => counted(use) > 0)).toEqual([
      name,
      "tryAnyMove",
    ]);
    expect(counted(name)).toEqual(1);
  });

  describe("reports how long a move waited", () => {
    const reported = () => reportAnswer.mock.calls.map(([times]) => times);
    const A_WHILE = expect.any(Number);

    test("for its answer", async () => {
      playFirstMove();
      expect(reported()).toEqual([]);

      await act(async () => answer.resolve(GOOD_MOVE));

      expect(reported()).toEqual([{ ms: A_WHILE, hadStockfish: false }]);
    });

    test("and whether Stockfish was there when it was made", async () => {
      download.set({ isReady: true });
      playFirstMove();
      download.set({ isReady: false });

      await act(async () => answer.resolve(GOOD_MOVE));

      expect(reported()).toEqual([{ ms: A_WHILE, hadStockfish: true }]);
    });

    test.each([
      ["plays another move", () => play("d2", "d4")],
      ["skips the puzzle", () => act(() => session.skip())],
      [
        "switches tabs",
        () => {
          vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
          act(() => document.dispatchEvent(new Event("visibilitychange")));
        },
      ],
    ])("until the player %s", (_, leave) => {
      playFirstMove();

      leave();

      expect(reported()).toEqual([{ leftMs: A_WHILE, hadStockfish: false }]);
    });

    test("until the player steps away from it, and not when they only lift a piece", async () => {
      playFirstMove();
      for (let press = 0; press < 2; press++) {
        act(() => {
          tries.pick("c2");
        });
        expect(reported()).toEqual([]);
      }

      act(() => tries.stepBack());

      expect(reported()).toEqual([{ leftMs: A_WHILE, hadStockfish: false }]);
    });

    test("only once, however the player goes on", async () => {
      playFirstMove();
      await act(async () => answer.resolve(GOOD_MOVE));

      act(() => session.skip());

      expect(reported()).toHaveLength(1);
    });

    test("without a time when there's no answer", async () => {
      vi.spyOn(console, "error").mockReturnValue();
      playFirstMove();

      await act(async () => answer.reject(new DownloadError("Failed to fetch")));

      expect(reported()).toEqual([{ hadStockfish: false }]);
    });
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
