const NETWORKS = { lowest: 1100, highest: 1900, step: 100 };
const CHESSCOM_IS_LOWER_BY = 300;
const STRONGEST_KNOWN = 2050;
const REAL_SLIP = 10;
const WORTH_CHECKING = 0.97;
const OVERSTATED = 0.87;
const FEW = 3;

export function levelToAsk({ site, players }) {
  const rating = players?.you.rating ?? null;
  const onLichess = rating + (site === "chesscom" ? CHESSCOM_IS_LOWER_BY : 0);
  if (rating === null || onLichess > STRONGEST_KNOWN) return null;
  const { lowest, highest, step } = NETWORKS;
  return Math.max(lowest, Math.min(highest, Math.round(onLichess / step) * step));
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

export async function countFewWhoAvoid(guesses, { before, after, played }, chanceAfter) {
  if (before - after < REAL_SLIP) return null;
  const moves = likeliest(guesses);
  const slip = Math.max(REAL_SLIP, (before - after) / 2);
  const isSlip = async (fen) => before - (await chanceAfter(fen)) >= slip;
  const [isSeen, ...slips] = await Promise.all([played, ...moves.map(({ fen }) => fen)].map(isSlip));
  if (!isSeen) return null;
  const shareOf = (isCounted) => moves.reduce((sum, { share }, i) => sum + (isCounted(i) ? share : 0), 0);
  const slipping = shareOf((i) => slips[i]) / shareOf(() => true);
  const few = Math.max(1, Math.round(10 * (1 - OVERSTATED * slipping)));
  return few <= FEW ? few : null;
}
