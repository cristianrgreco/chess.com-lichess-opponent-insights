import { chesscomDateToString } from "./utils.js";

export function parsePuzzleRating({ tactics }) {
  const highest = tactics?.highest;
  return highest?.rating === undefined ? null : { date: chesscomDateToString(highest.date), value: highest.rating };
}
