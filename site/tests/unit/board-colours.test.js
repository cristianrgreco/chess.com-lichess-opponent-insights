import { inkOn, luminanceOf, readFlag, toFlag, USUAL_COLOURS } from "@/board/colours.js";

test("carries both colours in a link", () => {
  expect(toFlag(USUAL_COLOURS.lichess)).toEqual("f0d9b5-b58863");
  expect(readFlag("f0d9b5-b58863")).toEqual(USUAL_COLOURS.lichess);
});

test.each([null, undefined, "", "f0d9b5", "red-blue", "f0d9b5-b58863;}", "b58863-f0d9b5", "777777-777777"])(
  "ignores %s",
  (flag) => {
    expect(readFlag(flag)).toBeNull();
  },
);

test("writes on every square in a colour that can be read", () => {
  for (const colour of [...USUAL_COLOURS.chesscom, ...USUAL_COLOURS.lichess, "#000000", "#315991", "#ffffff"]) {
    const [darker, lighter] = [colour, inkOn(colour)].map(luminanceOf).toSorted((a, b) => a - b);
    expect((lighter + 0.05) / (darker + 0.05)).toBeGreaterThan(4);
  }
});
