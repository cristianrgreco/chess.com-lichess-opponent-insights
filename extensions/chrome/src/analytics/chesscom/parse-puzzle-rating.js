import { chesscomDateToString } from "./utils.js";

export function parsePuzzleRating({ tactics }) {
  const ratings = [tactics?.highest, tactics?.lowest].filter((rating) => rating?.rating !== undefined);
  if (ratings.length === 0) {
    return null;
  }

  const latest = ratings.reduce((a, b) => (b.date > a.date ? b : a));

  return {
    date: chesscomDateToString(latest.date),
    value: latest.rating,
  };
}
