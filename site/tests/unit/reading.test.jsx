import { screen } from "@testing-library/react";
import { Reading } from "@/pages/game/Reading.jsx";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

const GAME = recordedGame("chesscom-031");
const CHANCES = GAME.positions.map(() => 50);
const STEPS = [
  { step: "check", movesAhead: 7, checking: [3, 8, 12] },
  { step: "explain", movesAhead: 9, checking: [8, 12] },
  { step: "dig", movesAhead: 10, checking: [12] },
];

const show = (chances, deeper) => renderInEnglish(<Reading game={GAME} chances={chances} deeper={deeper} />);
const marks = ({ container }) => container.querySelectorAll(".checked-moves path");
const done = () => screen.getByRole("progressbar").value;

test("counts the moves during the first read", () => {
  const page = show(CHANCES.slice(0, 5));

  expect(screen.getByText(/^Move 2 of/)).toBeVisible();
  expect(marks(page)).toHaveLength(0);
});

test.each(STEPS)("says how far ahead it looks and marks the moves it checks: $step", (deeper) => {
  const page = show(CHANCES, deeper);

  expect(screen.getByText(`Looking ${deeper.movesAhead} moves ahead`)).toBeVisible();
  expect(marks(page)).toHaveLength(deeper.checking.length);
});

test("fills the bar a little more at each step, and never before the story is ready", () => {
  const values = [undefined, ...STEPS].map((deeper) => {
    const { unmount } = show(CHANCES, deeper);
    const value = done();
    unmount();
    return value;
  });

  expect(values).toEqual([...new Set(values)].toSorted((a, b) => a - b));
  expect(values.at(-1)).toBeLessThan(100);
});
