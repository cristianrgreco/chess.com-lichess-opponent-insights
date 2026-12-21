import { useEffect, useMemo, useState } from "react";
import { readList, saveList } from "@/games/saved.js";
import { PROBLEMS, readGames, SiteError } from "@/games/sites.js";

const MOST_GAMES = 30;
const FRESH_MS = 60_000;

const lists = new Map();
const listKeyOf = ([site, username]) => `${site}/${username}`;
const isFresh = (player) => Date.now() - (lists.get(listKeyOf(player))?.checkedAt ?? 0) < FRESH_MS;
const isSameList = (a, b) =>
  a?.length === b.length && a.every(({ id, side }, i) => id === b[i].id && side === b[i].side);

const readPlayersLists = (players) =>
  Object.fromEntries(players.map((player) => [player[0], { games: lists.get(listKeyOf(player))?.games ?? null }]));

export function useGames(usernames) {
  const players = useMemo(() => Object.entries(usernames).filter(([, username]) => username), [usernames]);
  const [sites, setSites] = useState(() => readPlayersLists(players));
  const [isChecking, setIsChecking] = useState(() => !players.every(isFresh));

  useEffect(() => {
    let isCurrent = true;
    const update = (player, { games, problem = null, isLatest = false }) => {
      const key = listKeyOf(player);
      const known = lists.get(key);
      const kept = !games || isSameList(known?.games, games) ? (known?.games ?? null) : games;
      if (kept) lists.set(key, { games: kept, checkedAt: isLatest ? Date.now() : (known?.checkedAt ?? 0) });
      if (isCurrent) setSites((shown) => ({ ...shown, [player[0]]: { games: kept, problem } }));
    };

    async function check(player) {
      const [site, username] = player;
      if (isFresh(player)) return;
      if (!lists.has(listKeyOf(player))) {
        const saved = await readList(site, username);
        if (saved) update(player, { games: saved });
      }
      try {
        const games = (await readGames({ site, username, most: MOST_GAMES })).filter(({ moves }) => moves.length > 0);
        update(player, { games, isLatest: true });
        await saveList(site, username, games);
      } catch (err) {
        console.log(`Couldn't read the games from ${site}`, err);
        update(player, { problem: err instanceof SiteError ? err.problem : PROBLEMS.offline });
      }
    }
    Promise.all(players.map(check)).then(() => isCurrent && setIsChecking(false));
    return () => {
      isCurrent = false;
    };
  }, [players]);

  const games = useMemo(
    () =>
      Object.values(sites)
        .flatMap((site) => site.games ?? [])
        .toSorted((a, b) => b.playedAt - a.playedAt),
    [sites],
  );
  const problems = Object.entries(sites)
    .filter(([, { problem }]) => problem)
    .map(([site, { problem }]) => ({ site, problem }));

  return { games, problems, isChecking, isFirstTime: games.length === 0 && isChecking };
}
