import { isSecondPress, notePointer } from "@/double-press.js";

const press = (timeStamp, { x = 100, detail = 1 } = {}) => ({ timeStamp, detail, clientX: x, clientY: 100 });

test.each([
  ["taps the same place twice at once", [press(1000), press(1150)], [false, true]],
  ["taps a finger's width away", [press(2000), press(2150, { x: 120 })], [false, true]],
  ["taps the button beside it", [press(3000), press(3150, { x: 220 })], [false, false]],
  ["taps again a second later", [press(4000), press(5000)], [false, false]],
  ["taps three times", [press(6000), press(6150), press(6300)], [false, true, true]],
  ["presses Enter twice", [press(7000, { detail: 0 }), press(7050, { detail: 0 })], [false, false]],
])("knows a second press on a touch screen when the player %s", (_, events, expected) => {
  notePointer({ pointerType: "touch" });

  expect(events.map(isSecondPress)).toEqual(expected);
});

test("goes by the browser's own count for a mouse, because players choose their speed", () => {
  notePointer({ pointerType: "mouse" });

  expect([press(8000), press(8900, { detail: 2 })].map(isSecondPress)).toEqual([false, true]);
  expect([press(9000), press(9050)].map(isSecondPress)).toEqual([false, false]);
});
