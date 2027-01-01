import { readFlag, toFlag } from "@site/board/colours.js";
import { readStored, store } from "@/shared/storage.js";

const BOARDS = {
  chesscom: { selector: "wc-chess-board", layer: undefined },
  lichess: { selector: "cg-board", layer: "::before" },
};
const KEPT_COLOURS = "boardColours";
const LONGEST_WAIT_MS = 1_000;
const SQUARES = 8;
const MIDDLE = 0.5;

function findPicture({ selector, layer }) {
  const board = document.querySelector(selector);
  const [, address] = (board && getComputedStyle(board, layer).backgroundImage.match(/^url\("(https:.+?)"\)$/)) ?? [];
  return address ?? null;
}

async function readColours(address) {
  const picture = new Image();
  picture.crossOrigin = "anonymous";
  picture.src = address;
  await picture.decode();
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  const square = picture.naturalWidth / SQUARES;
  const size = square * MIDDLE;
  const colourOf = (column) => {
    context.drawImage(picture, (column + MIDDLE / 2) * square, (MIDDLE / 2) * square, size, size, 0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  };
  return readFlag(toFlag([colourOf(0), colourOf(1)]));
}

const giveUpAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve(null), ms));

async function findKept(address) {
  const kept = await readStored("session", KEPT_COLOURS, null);
  return kept?.address === address ? kept : null;
}

export async function knowsBoardColours(site) {
  const address = findPicture(BOARDS[site]);
  return address === null || (await findKept(address)) !== null;
}

async function readOnce(address) {
  const kept = await findKept(address);
  if (kept) return kept.colours;
  const colours = await readColours(address);
  await store("session", KEPT_COLOURS, { address, colours });
  return colours;
}

export async function readBoardColours(site) {
  try {
    const address = findPicture(BOARDS[site]);
    return address && (await Promise.race([readOnce(address), giveUpAfter(LONGEST_WAIT_MS)]));
  } catch (err) {
    console.log("Couldn't read the board's colours", err);
    return null;
  }
}
