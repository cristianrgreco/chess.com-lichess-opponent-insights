import { act, renderHook } from "@testing-library/react";
import { useGliding } from "@/hooks/useGliding.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const preferStillness = (matches) => vi.stubGlobal("matchMedia", () => ({ matches }));
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

test("glides to the engine's last number, and never past it", () => {
  preferStillness(false);
  const { result, rerender } = renderHook(({ target }) => useGliding(target), { initialProps: { target: 0 } });

  rerender({ target: 100 });
  wait(100);
  expect(result.current).toBeGreaterThan(0);
  expect(result.current).toBeLessThan(100);
  wait(500);
  expect(result.current).toEqual(100);

  rerender({ target: 200 });
  wait(100);
  expect(result.current).toBeGreaterThan(100);
  expect(result.current).toBeLessThan(200);
});

test("goes straight there for players who prefer less motion", () => {
  preferStillness(true);
  const { result, rerender } = renderHook(({ target }) => useGliding(target), { initialProps: { target: 0 } });

  rerender({ target: 100 });
  wait(20);
  expect(result.current).toEqual(100);
});
