import { fireEvent, render, screen } from "@testing-library/react";
import { pointingAt } from "@/board/pointing.js";
import { tap, touchAndLift } from "./support/tap.js";

const point = vi.fn();
const onTap = vi.fn();
const move = () => screen.getByText("Bg5+");
const lastPointedAt = () => point.mock.lastCall?.[0];

beforeEach(() => {
  vi.clearAllMocks();
  render(
    <>
      <p {...pointingAt("g5", point, onTap)}>Bg5+</p>
      <button type="button">
        <span {...pointingAt("d6", point, onTap)}>14…d6</span>
      </button>
      <i>elsewhere</i>
    </>,
  );
});

test.each(["mouse", "pen"])("marks the square for as long as a %s is over the move", (pointerType) => {
  fireEvent.pointerEnter(move(), { pointerType });
  expect(lastPointedAt()).toEqual("g5");

  fireEvent.pointerLeave(move(), { pointerType });
  expect(lastPointedAt()).toBeNull();
});

test.each(["touch", "pen"])(
  "keeps the mark after a tap with a %s, until the screen is touched again",
  (pointerType) => {
    tap(move(), pointerType);
    expect(lastPointedAt()).toEqual("g5");

    tap(screen.getByText("14…d6"), pointerType);
    expect(lastPointedAt()).toEqual("d6");

    tap(screen.getByText("elsewhere"), pointerType);
    expect(lastPointedAt()).toBeNull();
  },
);

test("marks nothing when the finger was only scrolling", () => {
  fireEvent.pointerEnter(move(), { pointerType: "touch" });
  fireEvent.pointerDown(move(), { pointerType: "touch" });
  fireEvent.pointerCancel(move(), { pointerType: "touch" });

  expect(lastPointedAt()).toBeNull();
});

test("goes out as usual after a mouse has pointed at a move that was tapped before", () => {
  touchAndLift(move());
  fireEvent.pointerEnter(move(), { pointerType: "mouse" });
  fireEvent.pointerLeave(move(), { pointerType: "mouse" });

  expect(lastPointedAt()).toBeNull();
});

test("only acts on a tap once the click has arrived, so that a scroll can't move something else under it", () => {
  touchAndLift(move());
  expect(onTap).not.toHaveBeenCalled();

  fireEvent.click(move());
  expect(onTap).toHaveBeenCalledOnce();
});

test("does nothing with a mouse's click, because its pointer stays where it is when the page scrolls", () => {
  fireEvent.pointerDown(move(), { pointerType: "mouse" });
  fireEvent.click(move());

  expect(onTap).not.toHaveBeenCalled();
});

test("does nothing with a click elsewhere, after a finger that was only scrolling", () => {
  fireEvent.pointerDown(move(), { pointerType: "touch" });
  fireEvent.pointerCancel(move(), { pointerType: "touch" });
  fireEvent.click(screen.getByText("elsewhere"));
  fireEvent.click(move());

  expect(onTap).not.toHaveBeenCalled();
});

test("leaves the click to the button that a move is in", () => {
  tap(screen.getByText("14…d6"));

  expect(onTap).not.toHaveBeenCalled();
});

test("has no click handler of its own, which screen readers would announce as something to press", () => {
  expect(pointingAt("g5", point, onTap)).not.toHaveProperty("onClick");
});
