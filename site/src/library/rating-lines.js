export const MONTHS_MS = 91 * 24 * 60 * 60_000;

export function pickDates(times, most, write) {
  const names = times.map(write);
  const starts = names.flatMap((name, i) => (i === 0 || name !== names[i - 1] ? [i] : []));
  const spaced = starts.reduce((kept, i) => {
    const isApart = kept.length === 0 || i - kept.at(-1) >= times.length / (most + 0.5);
    return isApart && i < times.length * 0.9 ? [...kept, i] : kept;
  }, []);
  return spaced.map((i) => ({ x: i / (times.length - 1), name: names[i] }));
}

export const inRange = (points) => {
  const from = Math.max(points.at(-1).at - MONTHS_MS, points[0].at);
  return points.filter(({ at }) => at >= from);
};

export function dailyLine(points, from, until, value = (rating) => rating) {
  const daily = points.filter(
    ({ at }, i) => i === points.length - 1 || new Date(at).toDateString() !== new Date(points[i + 1].at).toDateString(),
  );
  const line = daily.map(({ at, rating }) => ({ x: (at - from) / (until - from), y: value(rating), at }));
  return [{ ...line[0], x: 0 }, ...line, { ...line.at(-1), x: 1 }];
}

export function monthsBetween(from, until, write) {
  const starts = [];
  const date = new Date(from);
  for (let month = date.getMonth() + 1; ; month++) {
    const start = new Date(date.getFullYear(), month, 1).getTime();
    if (start >= until) return starts;
    starts.push({ x: (start - from) / (until - from), name: write(start, "short") });
  }
}
