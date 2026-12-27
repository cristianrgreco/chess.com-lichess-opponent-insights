import { keyOf } from "@/storage/saved.js";

export function describeBatch(games, { stories, batch }) {
  const toRead = games.filter((game) => !stories.has(keyOf(game)));
  const justRead = games.filter((game) => stories.has(keyOf(game)) && batch.read.has(keyOf(game)));
  const known = games.filter((game) => stories.has(keyOf(game)) && !batch.read.has(keyOf(game)));
  const newestKnown = Math.max(...known.map(({ playedAt }) => playedAt));
  return {
    id: batch.id,
    toRead: toRead.map(keyOf),
    read: justRead.length,
    total: toRead.length + justRead.length,
    isNew: known.length > 0 && [...toRead, ...justRead].every(({ playedAt }) => playedAt > newestKnown),
  };
}

export const shareOf = ({ toRead, read, total }, shares) =>
  toRead.reduce((sum, key) => sum + (shares.get(key) ?? 0), read) / total;
