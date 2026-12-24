import { act, screen } from "@testing-library/react";
import { Reading } from "@/pages/game/Reading.jsx";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

const GAME = recordedGame("chesscom-031");
const CLOSE = GAME.positions.map(() => 50);
const ONE_SIDED = CLOSE.map((chance, i) => (i > 4 ? 5 : chance));
const show = (chances, deeper = {}) => renderInEnglish(<Reading game={GAME} chances={chances} deeper={deeper} />);
const done = () => screen.getByRole("progressbar").value;

afterEach(() => vi.useRealTimers());

test.each([
  ["check", 10, CLOSE, "Double-checking the big swings…", /^The first read was quick.* 10 times as many/],
  ["explain", 40, CLOSE, "Working out what mattered…", /40 times as many positions for the key moves/],
  ["dig", 100, CLOSE, "This was a close game, digging deeper…", /100 times as many positions/],
  ["dig", 100, ONE_SIDED, "No clear answer yet, digging deeper…", /100 times as many positions/],
])("says why it's still reading at the step %j, %i times as deep", (step, times, chances, title, why) => {
  show(chances, { step, times });

  expect(screen.getByText(title)).toBeVisible();
  expect(screen.getByText(why)).toBeVisible();
});

test("takes turns between two reasons while it digs", () => {
  vi.useFakeTimers();
  show(CLOSE, { step: "dig", times: 100 });

  act(() => vi.advanceTimersByTime(2500));
  expect(screen.getByText("We only give a reason when two searches agree on it.")).toBeVisible();
  act(() => vi.advanceTimersByTime(2500));
  expect(screen.getByText(/100 times as many/)).toBeVisible();
});

test("counts the moves during the first read, and names the one that stands out only until it ends", () => {
  const { unmount } = show(ONE_SIDED.slice(0, 7));
  expect(screen.getByText(/^Move 3 of/)).toBeVisible();
  expect(screen.getByText("So far, one move stands out")).toBeVisible();
  unmount();

  show(ONE_SIDED, { step: "check", times: 10 });
  expect(screen.queryByText("So far, one move stands out")).toBeNull();
});

test("doesn't look finished before the story is ready", () => {
  const values = [{}, { step: "check" }, { step: "explain" }, { step: "dig" }].map((deeper) => {
    const { unmount } = show(CLOSE, { times: 10, ...deeper });
    const value = done();
    unmount();
    return value;
  });

  expect(values).toEqual(values.toSorted((a, b) => a - b));
  expect(values.at(-1)).toBeLessThan(100);
});
