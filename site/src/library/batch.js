import { keyOf } from "@/storage/saved.js";

export function describeBatch(games, { stories, batch }) {
  const toRead = games.filter((game) => !stories.has(keyOf(game)));
  const justRead = games.filter((game) => stories.has(keyOf(game)) && batch.read.has(keyOf(game)));
  const known = games.filter((game) => stories.has(keyOf(game)) && !batch.read.has(keyOf(game)));
  const isNew = (game) => {
    const before = known.filter(({ site }) => site === game.site);
    return before.length > 0 && before.every(({ playedAt }) => game.playedAt > playedAt);
  };
  return {
    id: batch.id,
    toRead: toRead.map(keyOf),
    read: justRead.length,
    total: toRead.length + justRead.length,
    isNew: [...toRead, ...justRead].every(isNew),
  };
}

export const shareOf = ({ toRead, read, total }, shares) =>
  toRead.reduce((sum, key) => sum + (shares.get(key) ?? 0), read) / total;
