const USUAL_LOSSES = {
  bullet: { time: 47, checkmate: 34, resignation: 14 },
  blitz: { time: 22, checkmate: 38, resignation: 35 },
  rapid: { time: 5, checkmate: 41, resignation: 48 },
};
const FEWEST_LOSSES = 30;
const STANDS_OUT = 10;
export const LOSS_ENDINGS = ["time", "checkmate", "resignation"];

const percent = (part, whole) => Math.round((100 * part) / whole);

export function compareLosses({ speed, known }) {
  const lost = known?.points.filter(({ lostBy }) => lostBy) ?? [];
  if (lost.length < FEWEST_LOSSES || !USUAL_LOSSES[speed]) return null;
  const usual = USUAL_LOSSES[speed];
  const total = usual.time + usual.checkmate + usual.resignation;
  const endings = LOSS_ENDINGS.map((ending) => {
    const shares = {
      yours: percent(lost.filter(({ lostBy }) => lostBy === ending).length, lost.length),
      usual: percent(usual[ending], total),
    };
    return { ending, ...shares, standsOut: shares.yours - shares.usual >= STANDS_OUT };
  });
  return { count: lost.length, endings };
}
