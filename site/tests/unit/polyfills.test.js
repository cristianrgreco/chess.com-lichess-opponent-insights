import main from "@/main.jsx?raw";

test("adds what older browsers lack before it loads anything else", () => {
  expect(main).toMatch(/^import "\.\/polyfills\.js";\n/);
});

test("adds what older browsers lack", () => {
  expect([1, 2, 3].toReversed()).toEqual([3, 2, 1]);
  expect([3, 1, 2].toSorted((a, b) => a - b)).toEqual([1, 2, 3]);
  expect(Map.groupBy([1, 2, 3], (number) => number % 2)).toEqual(
    new Map([
      [1, [1, 3]],
      [0, [2]],
    ]),
  );
});
