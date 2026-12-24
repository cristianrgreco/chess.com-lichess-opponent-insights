import { fitsBesideTheBoard } from "@/postgame/fits-beside-the-board.js";

const card = (titleLength, textLength) => ({ title: "t".repeat(titleLength), text: "x".repeat(textLength) });

test.each([
  ["en", 39, 85, true],
  ["en", 20, 86, false],
  ["ru", 28, 85, true],
  ["ru", 28, 86, false],
  ["ru", 29, 65, true],
  ["ru", 29, 66, false],
  ["a language that hasn't been measured", 29, 10, false],
])("in %s, a title of %i characters with a text of %i fits beside the board: %s", (language, title, text, fits) => {
  expect(fitsBesideTheBoard(card(title, text), language)).toBe(fits);
});
