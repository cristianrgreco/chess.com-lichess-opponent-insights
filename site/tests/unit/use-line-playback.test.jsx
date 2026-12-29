import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { startLine, useLinePlayback } from "@/hooks/useLinePlayback.js";

const LINE = { moves: ["e4", "e5", "Nf3"] };
const ANOTHER = { moves: ["d4", "d5"] };

function play(shown) {
  const { result } = renderHook(() => {
    const [current, setCurrent] = useState(shown);
    useLinePlayback(current, setCurrent);
    return [current, setCurrent];
  });
  return { stepOf: () => result.current[0]?.step, show: (next) => act(() => result.current[1](next)) };
}
const wait = (seconds) => {
  for (let i = 0; i < seconds; i++) act(() => vi.advanceTimersByTime(1000));
};
const preferStillness = (matches) => vi.stubGlobal("matchMedia", () => ({ matches }));

beforeEach(() => {
  vi.useFakeTimers();
  preferStillness(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("plays a line a move a second, and stops at its end", () => {
  const { stepOf } = play(startLine(LINE));
  expect(stepOf()).toEqual(0);
  wait(1);
  expect(stepOf()).toEqual(1);
  wait(5);
  expect(stepOf()).toEqual(3);
});

test.each([
  ["the whole line", { ...LINE, kind: "next" }, 3],
  ["only the better move, which later ones would hide,", { ...LINE, kind: "best" }, 1],
])("shows %s at once to players who prefer less motion", (_, line, step) => {
  preferStillness(true);
  const { stepOf } = play(startLine(line));
  expect(stepOf()).toEqual(step);
  wait(5);
  expect(stepOf()).toEqual(step);
});

test("stops playing once the player steps through the line", () => {
  const { stepOf, show } = play(startLine(LINE));
  wait(1);
  show({ line: LINE, step: 0, isWalked: true });
  wait(5);
  expect(stepOf()).toEqual(0);
});

test("starts again with another line, and leaves the page alone without one", () => {
  const { stepOf, show } = play(startLine(LINE));
  wait(2);
  show(startLine(ANOTHER));
  wait(1);
  expect(stepOf()).toEqual(1);

  show(null);
  wait(2);
  expect(stepOf()).toBeUndefined();
});
