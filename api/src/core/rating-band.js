const BAND_WIDTH = 200;

export function ratingBand({ currentRating, totalNumberOfGames }) {
  if (currentRating === null || totalNumberOfGames === 0) {
    return "unrated";
  }
  const lowest = Math.floor(currentRating / BAND_WIDTH) * BAND_WIDTH;
  return `${lowest}-${lowest + BAND_WIDTH - 1}`;
}
