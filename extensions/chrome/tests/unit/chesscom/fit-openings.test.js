import { fitOpenings } from "@/chesscom/fit-openings.js";

const SHORT_WINDOW = false;
const TALL_WINDOW = true;

const createOpenings = (pattern) =>
  Array.from(pattern, (kind, i) => ({
    name: `Opening ${i + 1}`,
    variations: kind === "v" ? [{ name: "Classical", games: 3 }] : [],
  }));
const toPattern = ({ rows }) => rows.map(({ variations }) => (variations.length ? "v" : "-")).join("");

test.each([
  ["vvvvv", { short: "vv-", tall: "vvvv" }],
  ["vvv--", { short: "vv-", tall: "vvv-" }],
  ["------", { short: "----", tall: "------" }],
  ["-----v-", { short: "----", tall: "------" }],
  ["v-vv", { short: "v-v", tall: "v-vv" }],
])("fits what it can of %s, leaving out the last variations before an opening", (pattern, { short, tall }) => {
  expect(toPattern(fitOpenings(createOpenings(pattern), SHORT_WINDOW))).toEqual(short);
  expect(toPattern(fitOpenings(createOpenings(pattern), TALL_WINDOW))).toEqual(tall);
});

test.each([SHORT_WINDOW, TALL_WINDOW])("never needs more room than there is (tall window: %s)", (isTallWindow) => {
  for (let i = 0; i < 2 ** 8; i++) {
    const pattern = i.toString(2).padStart(8, "0").replaceAll("0", "-").replaceAll("1", "v");
    const { rows, room, name, variations, gap } = fitOpenings(createOpenings(pattern), isTallWindow);
    const withVariations = rows.filter((row) => row.variations.length > 0).length;

    expect(rows.length * (name + gap) - gap + withVariations * variations).toBeLessThanOrEqual(room);
  }
});

test("is full only when some openings are left out", () => {
  expect(fitOpenings(createOpenings("vv-"), SHORT_WINDOW).isFull).toEqual(false);
  expect(fitOpenings(createOpenings("vv--"), SHORT_WINDOW).isFull).toEqual(true);
});
