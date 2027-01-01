import { useMemo, useState } from "react";
import { compareWithLevel } from "@/library/level.js";
import { isReadable } from "@/library/lists.js";

export function useComparisons({ storyOf }, games, { site, speed, fact }, { isWaiting, hasMistakes }) {
  const gamesChosen = `${site} ${speed}`;
  const [known, setKnown] = useState({});
  const { lastRead = null, atFirst = null, cameSoFar = [] } = known[gamesChosen] ?? {};
  const hasGames = games.length > 0;
  const read = hasGames && games.filter(isReadable).every(storyOf) ? games : lastRead;
  const found = useMemo(() => compareWithLevel(games, { storyOf, read, chosen: fact }), [games, storyOf, read, fact]);

  const names = found.map(({ name }) => name);
  const inFront = isWaiting ? names : (atFirst ?? names);
  const order = isWaiting ? names : [...cameSoFar, ...names.filter((name) => !cameSoFar.includes(name))];
  const isNew = atFirst?.join() !== inFront.join() || cameSoFar.join() !== order.join();
  if (hasGames && (read !== lastRead || isNew)) {
    setKnown({ ...known, [gamesChosen]: { lastRead: read, atFirst: inFront, cameSoFar: order } });
  }

  const hasRow = isWaiting || hasMistakes || inFront.length > 0;
  return {
    startsWithFacts: inFront.length > 0,
    facts: (hasRow ? found : [])
      .map((fact) => ({ ...fact, isLate: !inFront.includes(fact.name) }))
      .toSorted((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
  };
}
