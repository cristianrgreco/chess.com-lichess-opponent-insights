import { act, fireEvent, render, screen } from "@testing-library/react";
import { Hint } from "@/components/Hint.jsx";

const label = () => screen.getByRole("button", { name: "Missing a game?" });
const other = () => screen.getByRole("button", { name: "Another" });
const text = () => screen.queryByText("It comes later.");

const MOUSE = { pointerType: "mouse" };
const TOUCH = { pointerType: "touch" };
const LATER_TAP = { detail: 1, clientX: 300, clientY: 300 };

const point = () => fireEvent.pointerEnter(label(), MOUSE);
const leave = () => fireEvent.pointerLeave(label().parentElement, MOUSE);
const press = (pointer, click = { detail: 1 }) => {
  fireEvent.pointerDown(label(), pointer);
  fireEvent.click(label(), click);
};

beforeEach(() => {
  render(
    <>
      <Hint label="Missing a game?">It comes later.</Hint>
      <button type="button">Another</button>
    </>,
  );
});

function expectOpen(isOpen) {
  expect(Boolean(text())).toBe(isOpen);
  expect(label()).toHaveAttribute("aria-expanded", String(isOpen));
}

test("shows its text for as long as the mouse is over it", () => {
  expectOpen(false);
  point();
  expectOpen(true);
  leave();
  expectOpen(false);
});

test("keeps its text open after a click, until the next click", () => {
  point();
  press(MOUSE);
  leave();
  expectOpen(true);

  press(MOUSE);
  expectOpen(false);
});

test("opens with a tap and closes with the next one", () => {
  fireEvent.pointerEnter(label(), TOUCH);
  press(TOUCH);
  expectOpen(true);

  press(TOUCH, LATER_TAP);
  expectOpen(false);
});

test("opens and closes with the keyboard", () => {
  fireEvent.click(label(), { detail: 0 });
  expectOpen(true);
  fireEvent.click(label(), { detail: 0 });
  expectOpen(false);
});

test("stays open after a double click", () => {
  press(MOUSE);
  press(MOUSE, { detail: 2 });

  expectOpen(true);
});

test.each([
  ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
  ["a press elsewhere", () => fireEvent.pointerDown(other())],
  ["the focus going elsewhere", () => act(() => other().focus())],
])("closes with %s, also while the mouse is over it", (_, close) => {
  point();
  press(MOUSE);
  fireEvent.keyDown(document.body, { key: "a" });
  fireEvent.pointerDown(text());
  expectOpen(true);

  close();
  expectOpen(false);
});
