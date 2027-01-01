import { useCallback, useEffect, useRef, useState } from "react";
import { engineProblemOf } from "@/engine/download.js";
import { explainPlayed } from "@/game/played-move.js";
import { reportError } from "@/usage/usage.js";

const AHEAD = 2;

export function usePlayedMoves({ engine, game, ply, moments }) {
  const [explained, setExplained] = useState(() => new Map());
  const [attempt, setAttempt] = useState(0);
  const asked = useRef(new Map());
  const wanted = useRef([]);
  const isAsking = useRef(false);

  const noteProblem = useCallback((plies, err) => {
    const problem = engineProblemOf(err);
    setExplained(
      (known) =>
        new Map([...known, ...plies.filter((one) => !known.get(one)?.reason).map((one) => [one, { problem }])]),
    );
  }, []);

  const explain = useCallback(
    (next) => {
      const explaining =
        asked.current.get(next) ??
        explainPlayed(engine, game, next).then(
          (moment) => {
            setExplained((known) => new Map(known).set(next, moment));
            return moment;
          },
          (err) => {
            asked.current.delete(next);
            noteProblem([next], err);
            throw err;
          },
        );
      asked.current.set(next, explaining);
      return explaining;
    },
    [engine, game, noteProblem],
  );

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
        try {
          await explain(next);
        } catch (err) {
          noteProblem(wanted.current, err);
          wanted.current = [];
          console.error("Couldn't explain the move", err);
          reportError(err);
        }
      }
      isAsking.current = false;
    }
    explainAll();
  }, [explain, noteProblem, game, ply, moments, attempt]);

  function explainAgain() {
    setExplained((known) => new Map([...known].filter(([, { problem }]) => !problem)));
    setAttempt(attempt + 1);
  }

  const explainMoves = async (plies) =>
    new Map(await Promise.all(plies.map(async (next) => [next, await explain(next)])));

  return { explained, explainAgain, explainMoves };
}
