import { fitCard } from "@/lichess/card-fit.js";

const PADDING = 24;
const inColumn = (width) => fitCard(width - PADDING);

test.each([
  [212, { stacks: "always", isShort: true }],
  [303, { stacks: "always", isShort: true }],
  [304, { stacks: "always", isShort: false }],
  [344, { stacks: "always", isShort: false }],
  [345, { stacks: "when-long", isShort: false }],
  [350, { stacks: "when-long", isShort: false }],
])("in a column of %ipx, the card is laid out as %o", (width, layout) => {
  expect(inColumn(width)).toEqual(layout);
});
