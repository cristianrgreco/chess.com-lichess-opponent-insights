import { act, fireEvent } from "@testing-library/react";
import { columnOf, rowOf } from "@/board/pieces.js";

const WIDTH = 800;
const SQUARE = WIDTH / 8;

export function measureBoards() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: WIDTH,
    bottom: WIDTH,
  });
  Element.prototype.setPointerCapture = vi.fn();
}

export function pointerOn(board, { isFlipped = false, pointerType = "mouse" } = {}) {
  const placeOf = (square) => {
    const place = [columnOf(square), rowOf(square)].map((index) => (isFlipped ? 7 - index : index) + 0.5);
    return { clientX: place[0] * SQUARE, clientY: place[1] * SQUARE };
  };
  const send = (kind) => (square) =>
    act(async () => fireEvent[kind](board, { ...placeOf(square), pointerType, button: 0, pointerId: 1 }));
  const [down, move, up, cancel] = ["pointerDown", "pointerMove", "pointerUp", "pointerCancel"].map(send);
  const click = (square) => act(async () => fireEvent.click(board, { ...placeOf(square), detail: 1 }));

  return {
    down,
    move,
    up,
    cancel,
    click,
    async press(square) {
      await down(square);
      await up(square);
      await click(square);
    },
    async drag(from, to) {
      await down(from);
      await move(to);
      await up(to);
      if (pointerType === "mouse") await click(to);
    },
  };
}
