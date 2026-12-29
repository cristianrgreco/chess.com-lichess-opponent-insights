export const formatClock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function timeSpent(remaining, { initial, increment }, { side, site, mayBerserk, endsOnTheBoard }) {
  const offset = side === "white" ? 0 : 1;
  const start = [0, 1].map((colour) =>
    mayBerserk && wentBerserk(remaining[colour], initial)
      ? { initial: initial / 2, increment: 0 }
      : { initial, increment },
  );
  return {
    initial: start[offset].initial,
    spent: remaining.map((clock, ply) => {
      const { initial: first, increment: added } = start[ply % 2];
      const isWithoutIncrement = site === "lichess" && endsOnTheBoard && ply === remaining.length - 1;
      const before =
        ply > 1 ? remaining[ply - 2] + (isWithoutIncrement ? 0 : added) : first + (site === "chesscom" ? added : 0);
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
