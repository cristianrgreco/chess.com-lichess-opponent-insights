import { render } from "@testing-library/react";
import { MARKS, POINTED } from "@site/board/colours.js";
import Position from "@/postgame/components/Position.jsx";

const PAWN_ON_E4 = "4k3/8/8/8/4P3/8/8/4K3 b - - 0 1";
const PLAYED = { uci: "e2e4", tone: "bad" };
const [ON_LIGHT] = MARKS.bad;

const marksFor = (props) => {
  const { container } = render(
    <Position fen={PAWN_ON_E4} site="lichess" colours={["#ffffff", "#000000"]} {...props} />,
  );
  return Array.from(container.querySelectorAll("rect"))
    .filter((square) => MARKS.bad.includes(square.getAttribute("fill")))
    .map((square) => ["x", "y", "fill"].map((name) => square.getAttribute(name)));
};

test.each([
  [
    "white",
    [
      ["4", "6", ON_LIGHT],
      ["4", "4", ON_LIGHT],
    ],
  ],
  [
    "black",
    [
      ["3", "1", ON_LIGHT],
      ["3", "3", ON_LIGHT],
    ],
  ],
])("marks the squares of the last move from %s's side", (side, squares) => {
  expect(marksFor({ side, played: PLAYED })).toEqual(squares);
});

const pointedAt = (props) => {
  const { container } = render(
    <Position fen={PAWN_ON_E4} site="lichess" colours={["#ffffff", "#000000"]} {...props} />,
  );
  return Array.from(container.querySelectorAll(`[fill="${POINTED}"]`)).map((square) =>
    ["x", "y"].map((name) => Number(square.getAttribute(name))),
  );
};

test.each([
  ["white", [[4, 4]]],
  ["black", [[3, 3]]],
])("shows the square that the player points at from %s's side", (side, squares) => {
  expect(pointedAt({ side, pointed: "e4" })).toEqual(squares);
  expect(pointedAt({ side })).toEqual([]);
});

test("draws the pointed-at square over the last move's colour and under the piece", () => {
  const { container } = render(
    <Position
      fen={PAWN_ON_E4}
      side="white"
      site="lichess"
      colours={["#ffffff", "#000000"]}
      played={PLAYED}
      pointed="e4"
    />,
  );
  const onE4 = Array.from(container.querySelectorAll('[x="4"][y="4"]'), (part) => part.getAttribute("fill"));

  expect(onE4.slice(-3)).toEqual([ON_LIGHT, POINTED, null]);
});

test("marks nothing without a last move", () => {
  expect(marksFor({ side: "white" })).toEqual([]);
});
