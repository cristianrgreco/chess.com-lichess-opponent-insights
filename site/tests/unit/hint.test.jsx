import { act, fireEvent, render, screen } from "@testing-library/react";
import { Hint } from "@/components/Hint.jsx";

const label = () => screen.getByRole("button", { name: "Missing a game?" });
const other = () => screen.getByRole("button", { name: "Another" });
const text = () => screen.queryByText("It comes later.");

const MOUSE = { pointerType: "mouse" };
const TOUCH = { pointerType: "touch" };
const LATER_TAP = { detail: 1, clientX: 300, clientY: 300 };

const wait = (ms) => act(() => vi.advanceTimersByTime(ms));
const move = () => fireEvent.pointerMove(label(), MOUSE);
const enter = () => {
  fireEvent.pointerEnter(label(), MOUSE);
  move();
};
const point = () => {
  enter();
  wait(200);
};
const leave = () => fireEvent.pointerLeave(label().parentElement, MOUSE);
const press = (pointer, click = { detail: 1 }) => {
  fireEvent.pointerDown(label(), pointer);
  fireEvent.click(label(), click);
};

let rerender;

const page = (hasHint) => (
  <main>
    {hasHint && <Hint label="Missing a game?">It comes later.</Hint>}
    <button type="button">Another</button>
  </main>
);

beforeEach(() => {
  vi.useFakeTimers();
  ({ rerender } = render(page(true)));
});

afterEach(() => vi.useRealTimers());

function expectOpen(isOpen) {
  expect(Boolean(text())).toBe(isOpen);
  expect(label()).toHaveAttribute("aria-expanded", String(isOpen));
}

test("shows its text for as long as the mouse is over it", () => {
  expectOpen(false);
  point();
  expectOpen(true);
  leave();
  wait(500);
  expectOpen(false);
});

test("stays open while the mouse crosses the gap between the label and the text", () => {
  point();
  leave();
  wait(400);
  expectOpen(true);
  enter();
  wait(1000);

  expectOpen(true);
});

test("stays closed while the mouse keeps moving over it", () => {
  enter();
  for (let i = 0; i < 5; i++) {
    wait(150);
    move();
  }
  expectOpen(false);
  leave();
  wait(1000);

  expectOpen(false);
});

test.each([
  ["upwards", 10, false],
  ["downwards when there's no room above", -1, true],
])("opens %s", (_, top, isBelow) => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top });
  press(MOUSE);

  expect(text().classList.contains("hint__text--below")).toBe(isBelow);
});

test("says its text aloud when it opens", () => {
  const spoken = screen.getByRole("status");
  expect(spoken).toBeEmptyDOMElement();

  press(MOUSE);
  expect(spoken).toHaveTextContent("It comes later.");
});

test("keeps its text open after a click, until the next click", () => {
  point();
  press(MOUSE);
  leave();
  wait(1000);
  expectOpen(true);

  point();
  press(MOUSE);
  expectOpen(false);
});

test("opens with a tap and closes with the next one", () => {
  fireEvent.pointerEnter(label(), TOUCH);
  fireEvent.pointerMove(label(), TOUCH);
  wait(1000);
  expectOpen(false);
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

test.each([
  ["click", MOUSE, { detail: 2 }],
  ["tap", TOUCH, { detail: 1 }],
])("stays open after a double %s", (_, pointer, second) => {
  const place = { clientX: 600, clientY: 600 };
  press(pointer, { detail: 1, ...place });
  press(pointer, { ...second, ...place });

  expectOpen(true);
});

test("stays open while the page is scrolled with a finger", () => {
  press(MOUSE);
  fireEvent.pointerDown(other(), TOUCH);
  fireEvent.pointerCancel(other(), TOUCH);

  expectOpen(true);
});

test("gives the focus to the page when it goes away while it's open, without an error", () => {
  const onError = vi.fn((event) => event.preventDefault());
  window.addEventListener("error", onError);
  act(() => label().focus());
  press(MOUSE);

  rerender(page(false));

  expect(screen.getByRole("main")).toHaveFocus();
  expect(onError).not.toHaveBeenCalled();
  window.removeEventListener("error", onError);
});

test.each([
  ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
  ["a second press", () => press(MOUSE)],
  ["a press elsewhere", () => fireEvent.pointerUp(other())],
  ["the focus going elsewhere", () => act(() => other().focus())],
])("closes with %s, also while the mouse is over it", (_, close) => {
  point();
  press(MOUSE);
  fireEvent.keyDown(document.body, { key: "a" });
  fireEvent.pointerUp(text());
  expectOpen(true);

  close();
  move();
  wait(1000);
  expectOpen(false);

  leave();
  wait(200);
  point();
  expectOpen(true);
});

test.each([
  ["a press", () => press(MOUSE)],
  ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
])("stays closed after %s that comes before the mouse has rested", (_, close) => {
  press(MOUSE);
  enter();
  wait(100);
  close();
  wait(1000);

  expectOpen(false);
});

test("doesn't open under a pen when the page moves, for which Chromium makes up a mouse that never moves", () => {
  press({ pointerType: "pen" });
  press({ pointerType: "pen" }, LATER_TAP);
  fireEvent.pointerEnter(label(), MOUSE);
  wait(1000);

  expectOpen(false);
});
