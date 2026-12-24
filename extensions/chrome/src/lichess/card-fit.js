import { isSlim } from "@/lichess/tiles.js";

const ROOM_FOR_THE_TITLE_BESIDE_THE_BOARD = 321;

export const fitCard = (width) => ({
  stacks: width < ROOM_FOR_THE_TITLE_BESIDE_THE_BOARD ? "always" : "when-long",
  isShort: isSlim(width),
});
