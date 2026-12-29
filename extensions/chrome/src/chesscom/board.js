import { otherSide } from "@insights/board.js";

const MS_IN_A_SECOND = 1000;
const TENTHS_IN_A_SECOND = 10;

const toUci = ({ from, to, san }) => `${from}${to}${san.match(/=([QRBN])/)?.[1].toLowerCase() ?? ""}`;

export function watchBoard(onChange) {
  document.addEventListener("ca-board-changed", onChange);
  navigation.addEventListener("currententrychange", onChange);
  return () => {
    document.removeEventListener("ca-board-changed", onChange);
    navigation.removeEventListener("currententrychange", onChange);
  };
}

export function readBoard(document) {
  const { dataset } = document.documentElement;
  document.dispatchEvent(new Event("ca-read-board"));
  const { caBoard } = dataset;
  delete dataset.caBoard;
  if (!caBoard) return null;

  const { username, isFlipped, gameType, finished, ...players } = JSON.parse(caBoard);
  const isYours = (side) => players[side].name.toLowerCase() === username?.toLowerCase();
  const yourSide = ["white", "black"].find(isYours);
  const sideAtTheBottom = isFlipped ? "black" : "white";
  const side = yourSide ?? sideAtTheBottom;
  return {
    isYourGame: yourSide !== undefined,
    you: { side, ...players[side] },
    opponent: { side: otherSide(side), ...players[otherSide(side)] },
    gameType,
    finished: finished && readFinished(finished),
  };
}

function readFinished({ result, line, timeControl }) {
  const game = { result, isCheckmate: line.at(-1)?.san.endsWith("#") ?? false, moves: line.map(toUci) };
  if (!timeControl) return game;

  const [initial, increment] = [timeControl.baseTime, timeControl.increment].map((ms) => ms / MS_IN_A_SECOND);
  const clocks = [];
  for (const { time } of line) {
    const before = clocks.at(-2) ?? initial;
    clocks.push(time === undefined ? before : time / TENTHS_IN_A_SECOND);
  }
  return { ...game, clocks, timeControl: { initial, increment } };
}
