import { isSecondPress, notePointer } from "@/double-press.js";

const press = (timeStamp, { x = 100, detail = 1 } = {}) => ({ timeStamp, detail, clientX: x, clientY: 100 });
const areSecond = (events) => events.map((event) => isSecondPress(event));

test.each([
  ["taps the same place twice at once", [press(1000), press(1150)], [false, true]],
  ["taps a finger's width away", [press(2000), press(2150, { x: 120 })], [false, true]],
  ["taps the button beside it", [press(3000), press(3150, { x: 220 })], [false, false]],
  ["taps again a second later", [press(4000), press(5000)], [false, false]],
  ["taps three times", [press(6000), press(6150), press(6300)], [false, true, true]],
  ["presses Enter twice", [press(7000, { detail: 0 }), press(7050, { detail: 0 })], [false, false]],
])("knows a second press on a touch screen when the player %s", (_, events, expected) => {
  notePointer({ pointerType: "touch" });

  expect(areSecond(events)).toEqual(expected);
});

describe.each([
  ["mouse", 20_000],
  ["touch", 200_000],
])("a slow second press with a %s", (type, from) => {
  let start = from;
  function pressBoth(first, second, { after = 900, ...options } = {}) {
    notePointer({ pointerType: type });
    start += 10_000;
    return [isSecondPress(press(start), first), isSecondPress(press(start + after, options), second)];
  }

  test.each([
    ["showAnswer", "skip"],
    ["askNext", "showAnswer"],
  ])("on %s, which has become %s, does nothing for a second", (first, second) => {
    expect(pressBoth(first, second)).toEqual([false, true]);
    expect(pressBoth(first, second, { after: 1000 })).toEqual([false, false]);
    expect(pressBoth(first, second, { x: 220 })).toEqual([false, false]);
    expect(pressBoth(first, second, { detail: 0 })).toEqual([false, false]);
  });

  test.each([
    ["showBest", "nextInsight"],
    ["nextInsight", "showBest"],
    ["skip", "skip"],
  ])("lets a player in a hurry go on from %s to %s", (first, second) => {
    expect(pressBoth(first, second, { after: 600 })).toEqual([false, false]);
  });
});

test("goes by the browser's own count for a mouse, because players choose their speed", () => {
  notePointer({ pointerType: "mouse" });

  expect(areSecond([press(500_000), press(500_900, { detail: 2 })])).toEqual([false, true]);
  expect(areSecond([press(510_000), press(510_050)])).toEqual([false, false]);
});
