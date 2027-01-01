import { useEffect, useRef, useState } from "react";
import { explainPlayed } from "@/game/played-move.js";
import { reportError } from "@/usage/usage.js";

const STAYS_MS = 200;
const AHEAD = 2;

export function usePlayedMoves({ engine, game, ply }) {
  const [explained, setExplained] = useState(() => new Map());
  const asked = useRef(new Set());

  useEffect(() => {
    if (ply === null) return undefined;
    const timer = setTimeout(async () => {
      for (let next = ply; next <= Math.min(ply + AHEAD, game.moves.length - 1); next++) {
        if (asked.current.has(next)) continue;
        asked.current.add(next);
        try {
          const moment = await explainPlayed(engine, game, next);
          setExplained((known) => new Map(known).set(next, moment));
        } catch (err) {
          asked.current.delete(next);
          console.error("Couldn't explain the move", err);
          reportError(err);
          return;
        }
      }
    }, STAYS_MS);
    return () => clearTimeout(timer);
  }, [engine, game, ply]);

  return explained;
}
