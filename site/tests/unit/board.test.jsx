import { screen } from "@testing-library/react";
import { Board } from "@/components/Board.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { renderInEnglish } from "./support/render-in-english.jsx";

const EMPTY = "8/8/8/8/8/8/8/8 w - - 0 1";

test.each([
  ["White's", false, "abcdefgh", "87654321"],
  ["Black's", true, "hgfedcba", "12345678"],
])("labels the board from %s side", (_, isFlipped, files, ranks) => {
  const { container } = renderInEnglish(<Board fen={EMPTY} isFlipped={isFlipped} hasLabels label="Board" />);

  expect(container.querySelector(".board__files")).toHaveTextContent(files);
  expect(container.querySelector(".board__ranks")).toHaveTextContent(ranks);
});

test.each([
  ["White's", false, "600% 300%"],
  ["Black's", true, "100% 400%"],
])("marks the square that's pointed at under its piece, from %s side", (_, isFlipped, place) => {
  const { container } = renderInEnglish(
    <Board fen="8/8/8/6B1/8/8/8/8 w - - 0 1" isFlipped={isFlipped} pointed="g5" label="Board" />,
  );
  const [mark, piece] = container.querySelectorAll(".pointed, .piece");

  expect(mark).toHaveClass("pointed");
  expect(mark.style.translate).toEqual(place);
  expect(piece.style.translate).toEqual(place);
});

test("is only a picture for screen readers when it has a name", () => {
  const { rerender } = renderInEnglish(<Board fen={EMPTY} label="" />);
  expect(screen.queryByRole("img")).toBeNull();

  rerender(<Board fen={EMPTY} label="After 13.Qa4" />);
  expect(screen.getByRole("img", { name: "After 13.Qa4" })).toBeVisible();
});

test("brings its pieces along, so that it never shows without them", () => {
  const { container } = renderInEnglish(
    <>
      <Board fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" label="Board" />
      <PlayerRow name="You" ahead={{ pieces: ["q", "p"], points: 10 }} />
    </>,
  );
  const drawings = new Set(Array.from(container.querySelectorAll(".piece"), ({ src }) => src));

  expect(drawings.size).toEqual(12);
  expect([...drawings].filter((drawing) => !drawing.startsWith("data:image/svg+xml,"))).toEqual([]);
  for (const piece of container.querySelectorAll("[data-piece]")) {
    expect(piece.style.getPropertyValue("--picture")).toMatch(/^url\("data:image\/svg\+xml,/);
  }
});
