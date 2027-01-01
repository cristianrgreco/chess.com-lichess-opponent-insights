export const USUAL_COLOURS = { chesscom: ["#ebecd0", "#739552"], lichess: ["#f0d9b5", "#b58863"] };

const FLAG = /^([0-9a-f]{6})-([0-9a-f]{6})$/;
const DARK_INK = "#1f2a2c";
const LIGHT_INK = "#ffffff";

export const toFlag = (colours) => colours.map((colour) => colour.slice(1)).join("-");

export function readFlag(flag) {
  const colours =
    flag
      ?.match(FLAG)
      ?.slice(1)
      .map((digits) => `#${digits}`) ?? null;
  return colours && luminanceOf(colours[0]) > luminanceOf(colours[1]) ? colours : null;
}

export function luminanceOf(colour) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const value = parseInt(colour.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export const contrastOf = (a, b) => {
  const [darker, lighter] = [luminanceOf(a), luminanceOf(b)].toSorted((first, second) => first - second);
  return (lighter + 0.05) / (darker + 0.05);
};

export const inkOn = (colour) => (contrastOf(DARK_INK, colour) >= contrastOf(LIGHT_INK, colour) ? DARK_INK : LIGHT_INK);

export const MARKS = {
  on: ["#f3dd8a", "#c6ae4e"],
  good: ["#97d8ca", "#4c9f8f"],
  bad: ["#f19a84", "#cd6c55"],
};

export const POINTED = "#33b5ff";
export const POINTED_IN_TEXT = `${POINTED}47`;

export const ARROWS = {
  chesscom: {
    colours: { good: "#9fcf3f", bad: "#f8553f", plain: "#1f5fd0" },
    opacity: 0.8,
    shape: { start: 0.36, shaft: 0.11, head: 0.26, headLength: 0.36 },
  },
  lichess: {
    colours: { good: "#15781b", bad: "#882020", plain: "#003088" },
    opacity: 0.6,
    shape: { start: 0, shaft: 0.078, head: 0.3125, headLength: 0.469 },
  },
};

export function drawArrow([x1, y1], [x2, y2], { start, shaft, head, headLength }) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const neck = length - headLength;
  const point = (along, across) =>
    `${(x1 + ux * along - uy * across).toFixed(3)} ${(y1 + uy * along + ux * across).toFixed(3)}`;
  const points = [
    [start, -shaft],
    [neck, -shaft],
    [neck, -head],
    [length, 0],
    [neck, head],
    [neck, shaft],
    [start, shaft],
  ];
  return `M${points.map((corner) => point(...corner)).join("L")}z`;
}
