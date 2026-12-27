import { act, renderHook } from "@testing-library/react";
import { useFillingBar } from "@/hooks/useFillingBar.js";

const STARTING = { phase: "reading", read: 0, chances: [] };
const READING = { phase: "reading", read: 57, step: "dig", done: 0.8 };
const STORY = { phase: "explaining", story: "first" };
const ENDED = { phase: "complete", story: "last" };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function follow(first) {
  const { result, rerender } = renderHook((analysis) => useFillingBar(analysis), { initialProps: first });
  return { shown: () => result.current, next: rerender };
}
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

test("fills the bar before the story appears", () => {
  const { shown, next } = follow(READING);

  next(STORY);
  expect(shown()).toEqual({ ...READING, isRead: true });

  wait(250);
  expect(shown()).toEqual(STORY);
});

test("shows the newest analysis when it ends while the bar fills, without waiting longer", () => {
  const { shown, next } = follow(READING);

  next(STORY);
  wait(200);
  next(ENDED);
  wait(50);

  expect(shown()).toEqual(ENDED);
});

test("opens a game that was read before at once", () => {
  const { shown, next } = follow(STARTING);

  next(ENDED);

  expect(shown()).toEqual(ENDED);
});

test("says at once that the analysis failed", () => {
  const { shown, next } = follow(READING);

  next({ phase: "failed" });

  expect(shown()).toEqual({ phase: "failed" });
});
