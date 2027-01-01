import { useEffect, useRef, useState } from "react";
import { explainPlayed } from "@/game/played-move.js";
import { reportError } from "@/usage/usage.js";

const AHEAD = 2;

export function usePlayedMoves({ engine, game, ply, moments }) {
  const [explained, setExplained] = useState(() => new Map());
  const asked = useRef(new Set());
  const wanted = useRef([]);
  const isAsking = useRef(false);

  useEffect(() => {
    wanted.current =
      ply === null
        ? []
        : Array.from({ length: AHEAD + 1 }, (_, i) => ply + i).filter(
            (next) => next < game.moves.length && !moments.some((moment) => moment.ply === next),
          );

    async function explainAll() {
      if (isAsking.current) return;
      isAsking.current = true;
      let next;
      while ((next = wanted.current.find((one) => !asked.current.has(one))) !== undefined) {
        asked.current.add(next);
        try {
          const moment = await explainPlayed(engine, game, next);
          setExplained((known) => new Map(known).set(moment.ply, moment));
        } catch (err) {
          asked.current.delete(next);
          wanted.current = [];
          console.error("Couldn't explain the move", err);
          reportError(err);
        }
      }
      isAsking.current = false;
    }
    explainAll();
  }, [engine, game, ply, moments]);

  return explained;
}
