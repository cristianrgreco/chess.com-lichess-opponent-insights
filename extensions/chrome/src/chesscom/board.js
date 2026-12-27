const TENTHS = 10;
const MS = 1000;
const SHORTEST_TIME = 1;

function askThePage(document) {
  const { dataset } = document.documentElement;
  document.dispatchEvent(new Event("ca-read-board"));
  const { caBoard = "{}" } = dataset;
  delete dataset.caBoard;
  return JSON.parse(caBoard);
}

export const readBoardGameType = (document) => askThePage(document).gameType ?? null;

export function readFinishedBoard(document) {
  const { finished } = askThePage(document);
  if (!finished) return null;

  const { result, line, timeControl } = finished;
  return {
    result,
    moves: line.map(({ san }) => san),
    spent: timeControl ? readTimes(line, timeControl) : [],
    lastClocks: [0, 1].map((side) => (line.findLast((_, ply) => ply % 2 === side)?.time ?? NaN) / TENTHS),
  };
}

function readTimes(line, { baseTime, increment }) {
  const [start, added] = [baseTime, increment].map((ms) => (ms / MS) * TENTHS);
  return line.map(({ time }, ply) => {
    const before = line[ply - 2]?.time ?? start;
    return (time ? Math.max(before - time + added, SHORTEST_TIME) : SHORTEST_TIME) / TENTHS;
  });
}
