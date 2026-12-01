// Lichess has named the puzzle rating history both "Puzzles" and "puzzle"
const PUZZLE_HISTORY_NAMES = ["puzzle", "puzzles"];

/**
 * The latest puzzle rating from a Lichess rating history, or null if the player has never done puzzles.
 */
export function parsePuzzleRating(ratingHistory) {
  const latest = ratingHistory
    .find((history) => PUZZLE_HISTORY_NAMES.includes(history.name?.toLowerCase()))
    ?.points.at(-1);
  if (!latest) {
    return null;
  }

  // Points are [year, month (0-based), day, rating]
  const [year, month, day, rating] = latest;
  return {
    date: new Date(Date.UTC(year, month, day)).toISOString(),
    value: rating,
  };
}
