import { Board } from "@/components/Board.jsx";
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
