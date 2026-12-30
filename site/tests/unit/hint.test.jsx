import { useLayoutEffect } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Hint } from "@/components/Hint.jsx";

const label = () => screen.getByRole("button", { name: "Missing a game?" });
const other = () => screen.getByRole("button", { name: "Another" });
const text = () => screen.queryByText("It comes later.");

const MOUSE = { pointerType: "mouse" };
const TOUCH = { pointerType: "touch" };
const LATER_TAP = { detail: 1, clientX: 300, clientY: 300 };

const move = () => fireEvent.pointerMove(label(), MOUSE);
const point = () => {
  fireEvent.pointerEnter(label(), MOUSE);
  move();
};
const moveTo = (clientX, clientY) => fireEvent.pointerMove(document.body, { ...MOUSE, clientX, clientY });
const leave = () => moveTo(900, 900);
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
  ({ rerender } = render(page(true)));
});

function expectOpen(isOpen) {
  expect(Boolean(text())).toBe(isOpen);
  expect(label()).toHaveAttribute("aria-expanded", String(isOpen));
}

test("shows its text at once, for as long as the mouse is over it", () => {
  expectOpen(false);
  point();
  expectOpen(true);
  leave();
  expectOpen(false);
});

test("stays open while the mouse goes to the text and rests there, also when something else is under it", () => {
  point();
  vi.spyOn(label(), "getBoundingClientRect").mockReturnValue({
    left: 300,
    right: 400,
    top: 200,
    bottom: 220,
  });
  vi.spyOn(text(), "getBoundingClientRect").mockReturnValue({ left: 0, right: 400, top: 100, bottom: 190 });

  moveTo(350, 195);
  moveTo(20, 210);
  moveTo(20, 110);
  expectOpen(true);

  moveTo(20, 90);
  expectOpen(false);
});

test.each([
  [
    "the page is scrolled away from under it",
    () => fireEvent.pointerOver(other(), { ...MOUSE, clientX: 900, clientY: 900 }),
  ],
  ["it leaves the window", () => fireEvent.pointerLeave(document.documentElement, MOUSE)],
])("closes when the mouse doesn't move but %s", (_, goAway) => {
  point();
  goAway();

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

test("stays on its side when the page has scrolled, however often it's placed again", () => {
  const box = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 10 });
  press(MOUSE);
  box.mockReturnValue({ top: -40 });
  fireEvent(window, new Event("resize"));
  rerender(page(true));

  expect(text()).not.toHaveClass("hint__text--below");
});

test("follows its label when the page around it changes", () => {
  press(MOUSE);
  vi.spyOn(label(), "offsetTop", "get").mockReturnValue(40);
  rerender(page(true));

  expect(text().style.getPropertyValue("--label-top")).toBe("40px");
});

test("copes with a mouse that moves on while the text is going away", () => {
  const MovesWhenRemoved = () => {
    useLayoutEffect(() => () => fireEvent.pointerMove(document.body, { ...MOUSE, clientX: 950, clientY: 950 }), []);
    return "It comes later.";
  };
  const onError = vi.fn((event) => event.preventDefault());
  window.addEventListener("error", onError);
  rerender(
    <Hint label="Missing a game?">
      <MovesWhenRemoved />
    </Hint>,
  );
  point();
  leave();

  expectOpen(false);
  expect(onError).not.toHaveBeenCalled();
  window.removeEventListener("error", onError);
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
  expectOpen(true);

  point();
  press(MOUSE);
  expectOpen(false);
});

test("opens with a tap and closes with the next one", () => {
  fireEvent.pointerEnter(label(), TOUCH);
  fireEvent.pointerMove(label(), TOUCH);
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
  expectOpen(false);

  leave();
  point();
  expectOpen(true);
});

test("doesn't open under a pen when the page moves, for which Chromium makes up a mouse that never moves", () => {
  press({ pointerType: "pen" });
  press({ pointerType: "pen" }, LATER_TAP);
  fireEvent.pointerEnter(label(), MOUSE);

  expectOpen(false);
});
