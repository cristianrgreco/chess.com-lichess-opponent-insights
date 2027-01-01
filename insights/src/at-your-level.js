const NETWORKS = { lowest: 1100, highest: 1900, step: 100 };
const CHESSCOM_IS_LOWER_BY = 300;
const KNOWN = { lowest: 800, highest: 2050 };
const REAL_SLIP = 10;
const WORTH_CHECKING = 0.97;
const AMONG_THOSE_WHO_SLIPPED = 1.2;
const OVERSTATED = 0.87;
const MOST_AVOID = 8;
const FEW_AVOID = 3;

function ratingOnLichess({ site, players }) {
  const rating = players?.you.rating ?? null;
  return rating === null ? null : rating + (site === "chesscom" ? CHESSCOM_IS_LOWER_BY : 0);
}

export function levelToAsk(game) {
  const rating = ratingOnLichess(game);
  if (rating === null) return null;
  const { lowest, highest, step } = NETWORKS;
  return Math.max(lowest, Math.min(highest, Math.round(rating / step) * step));
}

export function likeliest(guesses) {
  let seen = 0;
  return guesses
    .toSorted((a, b) => b.share - a.share)
    .filter(({ share }) => {
      const isWorthIt = seen < WORTH_CHECKING;
      seen += share;
      return isWorthIt;
    });
}

export async function findShareSlipping(guesses, { before, after }, chanceAfter) {
  const moves = likeliest(guesses);
  const chances = await Promise.all(moves.map(({ fen }) => chanceAfter(fen)));
  const slip = Math.max(REAL_SLIP, (before - after) / 2);
  const shareOf = (isCounted) => moves.reduce((sum, { share }, i) => sum + (isCounted(chances[i]) ? share : 0), 0);
  return shareOf((chance) => before - chance >= slip) / shareOf(() => true);
}

export function countWhoAvoid(game, slipping) {
  const rating = ratingOnLichess(game);
  const most = Math.min(9, Math.floor(10 * (1 - AMONG_THOSE_WHO_SLIPPED * slipping)));
  if (most >= MOST_AVOID) return rating >= KNOWN.lowest ? most : null;
  const few = Math.max(1, Math.round(10 * (1 - OVERSTATED * slipping)));
  return few <= FEW_AVOID && rating <= KNOWN.highest ? few : null;
}
