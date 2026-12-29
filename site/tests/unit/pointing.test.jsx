import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { pointingAt } from "@/board/pointing.js";
import { tap, touchAndLift } from "./support/tap.js";

const onTap = vi.fn();
const onSet = vi.fn();
const inText = () => screen.getByText("Bg5+");
const inButton = () => screen.getByText("14…d6");
const elsewhere = () => screen.getByText("elsewhere");
const marked = () => screen.getByRole("status").textContent;

function Moves() {
  const [pointed, setPointed] = useState(null);
  const point = (next) => {
    onSet();
    setPointed(next);
  };
  return (
    <>
      <p {...pointingAt({ square: "g5", text: "Bg5+" }, point, onTap)}>Bg5+</p>
      <button type="button">
        <span {...pointingAt({ square: "d6", text: "14…d6" }, point, onTap)}>14…d6</span>
      </button>
      <i>elsewhere</i>
      <output>{pointed?.square}</output>
    </>
  );
}

beforeEach(() => {
  render(<Moves />);
});

test.each(["mouse", "pen"])("marks the square for as long as a %s is over the move", (pointerType) => {
  fireEvent.pointerEnter(inText(), { pointerType });
  expect(marked()).toEqual("g5");

  fireEvent.pointerLeave(inText(), { pointerType });
  expect(marked()).toEqual("");
});

test("goes out when the mouse leaves after a click", () => {
  touchAndLift(inText(), "mouse");

  expect(marked()).toEqual("");
});

describe.each(["touch", "pen"])("after a tap with a %s", (pointerType) => {
  test("keeps the mark until the screen is touched again", () => {
    tap(inText(), pointerType);
    expect(marked()).toEqual("g5");

    tap(inButton(), pointerType);
    expect(marked()).toEqual("d6");

    tap(elsewhere(), pointerType);
    expect(marked()).toEqual("");
  });

  test("keeps the mark when Chromium makes up a mouse, because the page moved under a still pointer", () => {
    tap(inText(), pointerType);
    for (const move of [inText(), inButton()]) {
      fireEvent.pointerEnter(move, { pointerType: "mouse" });
      fireEvent.pointerLeave(move, { pointerType: "mouse" });
    }

    expect(marked()).toEqual("g5");
  });

  test("follows a mouse again once it really moves", () => {
    tap(inText(), pointerType);
    fireEvent.pointerEnter(inButton(), { pointerType: "mouse" });
    fireEvent.pointerMove(inButton(), { pointerType: "mouse" });
    expect(marked()).toEqual("d6");

    fireEvent.pointerLeave(inButton(), { pointerType: "mouse" });
    expect(marked()).toEqual("");
  });

  test("leaves no listener behind", () => {
    tap(inText(), pointerType);
    tap(inText(), pointerType);
    onSet.mockClear();

    tap(elsewhere(), pointerType);
    tap(elsewhere(), pointerType);

    expect(onSet).toHaveBeenCalledOnce();
  });
});

test("keeps the second move's mark when two fingers are lifted", () => {
  for (const step of ["pointerDown", "pointerLeave"]) {
    for (const move of [inText(), inButton()]) fireEvent[step](move, { pointerType: "touch" });
  }

  expect(marked()).toEqual("d6");
});

test("marks nothing when the finger was only scrolling", () => {
  fireEvent.pointerEnter(inText(), { pointerType: "touch" });
  fireEvent.pointerDown(inText(), { pointerType: "touch" });
  fireEvent.pointerCancel(inText(), { pointerType: "touch" });
  fireEvent.pointerLeave(inText(), { pointerType: "touch" });

  expect(marked()).toEqual("");
});

describe("what a tap does besides", () => {
  test("waits for the click, so that a scroll can't move something else under it", () => {
    touchAndLift(inText(), "touch");
    expect(onTap).not.toHaveBeenCalled();

    fireEvent.click(inText());
    expect(onTap).toHaveBeenCalledOnce();
  });

  test("doesn't happen for a mouse's click, because its pointer stays where it is when the page scrolls", () => {
    tap(inText(), "mouse");

    expect(onTap).not.toHaveBeenCalled();
  });

  test("doesn't happen for a click elsewhere, after a finger that was only scrolling", () => {
    fireEvent.pointerDown(inText(), { pointerType: "touch" });
    fireEvent.pointerCancel(inText(), { pointerType: "touch" });
    fireEvent.click(elsewhere());
    fireEvent.click(inText());

    expect(onTap).not.toHaveBeenCalled();
  });

  test("is left to the button that a move is in", () => {
    tap(inButton());

    expect(onTap).not.toHaveBeenCalled();
  });

  test("needs no click handler on the move, which screen readers would announce as something to press", () => {
    expect(pointingAt({ square: "g5", text: "Bg5+" }, onSet, onTap)).not.toHaveProperty("onClick");
  });
});
