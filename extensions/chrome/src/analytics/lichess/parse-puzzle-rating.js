const PUZZLE_HISTORY_NAMES = ["puzzle", "puzzles"];

export function parsePuzzleRating(ratingHistory) {
  const latest = ratingHistory
    .find((history) => PUZZLE_HISTORY_NAMES.includes(history.name?.toLowerCase()))
    ?.points.at(-1);
  if (!latest) {
    return null;
  }

  const [year, month, day, rating] = latest;
  return {
    date: new Date(Date.UTC(year, month, day)).toISOString(),
    value: rating,
  };
}
