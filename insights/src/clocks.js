const COMMON_TIME_CONTROLS = [
  [30, 0],
  [20, 1],
  [60, 0],
  [60, 1],
  [120, 0],
  [120, 1],
  [180, 0],
  [180, 1],
  [180, 2],
  [300, 0],
  [300, 1],
  [300, 2],
  [300, 3],
  [300, 5],
  [600, 0],
  [600, 5],
  [900, 0],
  [900, 10],
  [1200, 0],
  [1800, 0],
  [1800, 20],
  [3600, 0],
];
const CLEARLY_BETTER_SECONDS = 0.5;
const TOLERANCE_SECONDS = 2;

export const formatClock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const ofColour = (values, offset) => values.filter((_, ply) => ply % 2 === offset);
const sum = (values) => values.reduce((total, value) => total + value, 0);

export function timeSpent(remaining, { initial, increment }, side, site) {
  const offset = side === "white" ? 0 : 1;
  const start = [0, 1].map((colour) =>
    site === "lichess" && wentBerserk(remaining[colour], initial)
      ? { initial: initial / 2, increment: 0 }
      : { initial, increment },
  );
  return {
    initial: start[offset].initial,
    spent: remaining.map((clock, ply) => {
      const { initial: first, increment: added } = start[ply % 2];
      const before = ply > 1 ? remaining[ply - 2] + added : first + (site === "chesscom" ? added : 0);
      return Math.max(0, before - clock);
    }),
  };
}

function wentBerserk(firstClock, initial) {
  return firstClock !== undefined && firstClock <= initial / 2 + 1 && firstClock > initial / 2 - 15;
}

const TYPICAL_MOVES = 40;
const SPEEDS = {
  chesscom: [
    [180, "bullet"],
    [600, "blitz"],
    [Infinity, "rapid"],
  ],
  lichess: [
    [30, "ultraBullet"],
    [180, "bullet"],
    [480, "blitz"],
    [1500, "rapid"],
    [Infinity, "classical"],
  ],
};

export function speedOf(site, timeControl) {
  if (!timeControl) return null;
  const seconds = timeControl.initial + timeControl.increment * TYPICAL_MOVES;
  return SPEEDS[site].find(([limit]) => seconds < limit)[1];
}

export function inferTimeControl(spent, finalClocks) {
  const toMove = spent.length % 2;
  const errorOf = ([initial, increment]) =>
    Math.max(
      ...[0, 1].map((offset) => {
        const times = ofColour(spent, offset);
        const unrecorded = initial + increment * times.length - sum(times) - finalClocks[offset];
        return offset === toMove ? Math.max(0, -unrecorded) : Math.abs(unrecorded);
      }),
    );
  const [best, second] = COMMON_TIME_CONTROLS.map((control) => ({ control, error: errorOf(control) })).toSorted(
    (a, b) => a.error - b.error,
  );
  if (best.error > TOLERANCE_SECONDS || second.error - best.error < CLEARLY_BETTER_SECONDS) return null;
  const [initial, increment] = best.control;
  return { initial, increment };
}

export function remainingClocks(spent, { initial, increment }) {
  const clocks = [initial, initial];
  return spent.map((time, ply) => {
    clocks[ply % 2] = Math.max(0, clocks[ply % 2] - time + increment);
    return clocks[ply % 2];
  });
}
