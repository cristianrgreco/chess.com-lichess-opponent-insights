const DAY = 86_400_000;
const MONDAY = 1;

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysBefore = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - days);

export function groupByTime(games, now = new Date(), firstDay = MONDAY) {
  const today = startOfDay(now);
  const week = daysBefore(today, (today.getDay() - firstDay + 7) % 7);
  const starts = [
    ["today", today],
    ["yesterday", daysBefore(today, 1)],
    ["thisWeek", week],
    ["lastWeek", daysBefore(week, 7)],
    ["thisMonth", new Date(today.getFullYear(), today.getMonth(), 1)],
  ];
  const nameOf = (playedAt) => {
    const [name] = starts.find(([, start]) => playedAt >= start.getTime()) ?? [];
    if (name) return name;
    const date = new Date(playedAt);
    return `${date.getFullYear()}-${date.getMonth() + 1}`;
  };
  return Array.from(
    Map.groupBy(games, ({ playedAt }) => nameOf(playedAt)),
    ([name, group]) => ({ name, games: group }),
  );
}

export const isRecent = (playedAt, now = Date.now()) => now - playedAt < 7 * DAY;

export const recordOf = (games) =>
  Object.fromEntries(
    ["won", "lost", "drew"].map((result) => [result, games.filter((game) => game.result === result).length]),
  );
