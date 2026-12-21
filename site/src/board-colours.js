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

const contrastOf = (a, b) => {
  const [darker, lighter] = [luminanceOf(a), luminanceOf(b)].toSorted((first, second) => first - second);
  return (lighter + 0.05) / (darker + 0.05);
};

export const inkOn = (colour) => (contrastOf(DARK_INK, colour) >= contrastOf(LIGHT_INK, colour) ? DARK_INK : LIGHT_INK);
