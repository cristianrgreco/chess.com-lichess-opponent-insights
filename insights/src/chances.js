const CENTIPAWN_CAP = 1000;
const STEEPNESS = 0.00368208;
const LOSS_SCALE = 103.1668;
const LOSS_DECAY = 0.04354415;
const LOSS_OFFSET = 2.1669;

export function winningChance({ cp, mate = null, isCheckmate = false, isDraw = false }) {
  if (isCheckmate) return 0;
  if (isDraw) return 50;
  const score = mate === null ? cp : mate > 0 ? Infinity : -Infinity;
  const capped = Math.max(-CENTIPAWN_CAP, Math.min(CENTIPAWN_CAP, score));
  return 100 / (1 + Math.exp(-STEEPNESS * capped));
}

const moveAccuracy = (before, after) =>
  after >= before
    ? 100
    : Math.max(0, Math.min(100, LOSS_SCALE * Math.exp(-LOSS_DECAY * (before - after)) - LOSS_OFFSET));

const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length;
const deviation = (values) => {
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
};

export function accuracyOf(chancesOfMover, isCounted) {
  const plies = chancesOfMover.length - 1;
  const size = Math.max(2, Math.min(8, Math.floor(plies / 10)));
  const windows = Array.from({ length: plies }, (_, ply) => {
    const start = Math.max(0, Math.min(ply - size + 2, chancesOfMover.length - size));
    return chancesOfMover.slice(start, start + size);
  });
  const moves = windows
    .map((window, ply) => ({
      ply,
      accuracy: moveAccuracy(chancesOfMover[ply], chancesOfMover[ply + 1]),
      weight: Math.max(0.5, Math.min(12, deviation(window))),
    }))
    .filter(({ ply }) => isCounted(ply));
  if (moves.length === 0) return null;

  const totalWeight = moves.reduce((total, { weight }) => total + weight, 0);
  const weighted = moves.reduce((total, { accuracy, weight }) => total + accuracy * weight, 0) / totalWeight;
  const harmonic = moves.length / moves.reduce((total, { accuracy }) => total + 1 / Math.max(accuracy, 1), 0);
  return Math.round((weighted + harmonic) / 2);
}
