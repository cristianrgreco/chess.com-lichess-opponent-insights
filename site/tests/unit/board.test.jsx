import { act, fireEvent, screen } from "@testing-library/react";
import { Board } from "@/components/Board.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { measureBoards, pointerOn } from "./support/on-the-board.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

const EMPTY = "8/8/8/8/8/8/8/8 w - - 0 1";

test.each([
  ["White's", false, "abcdefgh", "87654321"],
  ["Black's", true, "hgfedcba", "12345678"],
])("labels the board from %s side", (_, isFlipped, files, ranks) => {
  const { container } = renderInEnglish(<Board fen={EMPTY} isFlipped={isFlipped} hasLabels label="Board" />);

  expect(container.querySelector(".board__files")).toHaveTextContent(files);
  expect(container.querySelector(".board__ranks")).toHaveTextContent(ranks);
});

test.each([
  ["White's", false, "600% 300%"],
  ["Black's", true, "100% 400%"],
])("marks the square that's pointed at under its piece, from %s side", (_, isFlipped, place) => {
  const { container } = renderInEnglish(
    <Board fen="8/8/8/6B1/8/8/8/8 w - - 0 1" isFlipped={isFlipped} pointed="g5" label="Board" />,
  );
  const [mark, piece] = container.querySelectorAll(".pointed, .piece");

  expect(mark).toHaveClass("pointed");
  expect(mark.style.translate).toEqual(place);
  expect(piece.style.translate).toEqual(place);
});

test("is only a picture for screen readers when it has a name", () => {
  const { rerender } = renderInEnglish(<Board fen={EMPTY} label="" />);
  expect(screen.queryByRole("img")).toBeNull();

  rerender(<Board fen={EMPTY} label="After 13.Qa4" />);
  expect(screen.getByRole("img", { name: "After 13.Qa4" })).toBeVisible();
});

test("brings its pieces along, so that it never shows without them", () => {
  const { container } = renderInEnglish(
    <>
      <Board fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" label="Board" />
      <PlayerRow name="You" ahead={{ pieces: ["q", "p"], points: 10 }} />
    </>,
  );
  const drawings = new Set(Array.from(container.querySelectorAll(".piece"), ({ src }) => src));

  expect(drawings.size).toEqual(12);
  expect([...drawings].filter((drawing) => !drawing.startsWith("data:image/svg+xml,"))).toEqual([]);
  for (const piece of container.querySelectorAll("[data-piece]")) {
    expect(piece.style.getPropertyValue("--picture")).toMatch(/^url\("data:image\/svg\+xml,/);
  }
});

describe("a board that takes moves", () => {
  const PAWN_AND_KING = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
  const onPick = vi.fn((square) => square);

  function show({ picked = null, ...props } = {}) {
    const { container, rerender } = renderInEnglish(<div />);
    const update = (changes) =>
      rerender(
        <Board
          fen={PAWN_AND_KING}
          label="Start"
          onPick={onPick}
          canDrag={(square) => ["e1", "e2"].includes(square)}
          {...props}
          {...changes}
        />,
      );
    update({ picked });
    return { board: container.firstElementChild, update };
  }

  beforeEach(() => {
    onPick.mockClear();
    measureBoards();
  });

  const picks = () => onPick.mock.calls.map(([square]) => square);

  test.each([
    ["mouse", false],
    ["mouse", true],
    ["touch", false],
  ])("picks a piece with a %s, and plays it where it's dropped, turned around: %s", async (pointerType, isFlipped) => {
    const { board, update } = show({ isFlipped });
    const pointer = pointerOn(board, { pointerType, isFlipped });
    await pointer.down("e2");
    expect(picks()).toEqual(["e2"]);
    update({ picked: "e2" });
    await pointer.move("e4");
    expect(board).toHaveClass("board--dragging");
    await pointer.up("e4");

    expect(picks()).toEqual(["e2", "e4"]);
    expect(board).not.toHaveClass("board--dragging");
  });

  test("puts a piece back when it's pressed again, but not when it's dropped where it was", async () => {
    const { board } = show({ picked: "e2" });
    const pointer = pointerOn(board);

    await pointer.down("e2");
    await pointer.move("e2");
    await pointer.up("e2");
    expect(picks()).toEqual([]);

    await pointer.press("e2");
    expect(picks()).toEqual(["e2"]);
  });

  test("does nothing with another mouse button", async () => {
    const { board } = show();

    await act(async () =>
      fireEvent.pointerDown(board, { clientX: 450, clientY: 650, pointerType: "mouse", button: 2 }),
    );

    expect(picks()).toEqual([]);
  });

  describe("on a page that scrolls", () => {
    const finger = { pointerType: "touch" };

    test("waits until a finger's tap is over, because it may be about to scroll", async () => {
      const { board } = show({ canScroll: true });
      const pointer = pointerOn(board, finger);

      await pointer.down("e2");
      await pointer.up("e2");
      expect(picks()).toEqual([]);
      await pointer.click("e2");
      expect(picks()).toEqual(["e2"]);
    });

    test("plays nothing when the finger scrolls or lifts elsewhere", async () => {
      const { board } = show({ canScroll: true });
      const pointer = pointerOn(board, finger);

      await pointer.down("e2");
      await pointer.cancel("e3");
      await pointer.up("e2");
      await pointer.drag("e2", "e4");

      expect(picks()).toEqual([]);
    });

    test("drags a piece that was tapped first", async () => {
      const { board } = show({ canScroll: true, picked: "e2" });

      await pointerOn(board, finger).drag("e2", "e4");

      expect(picks()).toEqual(["e4"]);
      expect(board).toHaveClass("board--scrolls");
      expect(screen.getByRole("button", { name: "e2, pawn, White" })).toHaveClass("square--picked");
    });

    test("lets a mouse drag at once, because it doesn't scroll", async () => {
      const { board } = show({ canScroll: true });

      await pointerOn(board).drag("e2", "e4");

      expect(picks()).toEqual(["e2", "e4"]);
    });
  });

  test("tells a screen reader its position, and what can be done with it", () => {
    renderInEnglish(
      <>
        <Board fen={PAWN_AND_KING} label="After 13.Qa4" describedBy="hint" onPick={onPick} />
        <p id="hint">Try any move</p>
      </>,
    );

    expect(screen.getByRole("group", { name: "After 13.Qa4" })).toHaveAccessibleDescription("Try any move");
  });
});
