import { useMemo, useState } from "react";
import { compareWithLevel } from "@/library/level.js";
import { isReadable } from "@/library/lists.js";

export function useComparisons({ storyOf }, games, { site, speed, fact }, { isWaiting, hasMistakes }) {
  const gamesChosen = `${site} ${speed}`;
  const [known, setKnown] = useState({});
  const { lastRead = null, atFirst = null } = known[gamesChosen] ?? {};
  const isAllRead = games.length > 0 && games.filter(isReadable).every(storyOf);
  const read = isAllRead ? games : lastRead;
  const found = useMemo(() => compareWithLevel(games, { storyOf, read, chosen: fact }), [games, storyOf, read, fact]);
  const settled = isWaiting ? found : (atFirst ?? found);
  if (read !== lastRead || settled !== atFirst) {
    setKnown({ ...known, [gamesChosen]: { lastRead: read, atFirst: settled } });
  }
  const inFront = settled.map(({ name }) => name);
  const hasRow = isWaiting || hasMistakes || inFront.length > 0;
  const shown = hasRow ? found : [];

  const placeOf = ({ name }) => (inFront.includes(name) ? inFront.indexOf(name) : inFront.length);
  return {
    startsWithFacts: inFront.length > 0,
    facts: shown
      .map((fact) => ({ ...fact, isLate: !inFront.includes(fact.name) }))
      .toSorted((a, b) => placeOf(a) - placeOf(b)),
  };
}
