import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { download } from "@/engine/download.js";
import { reportAnswer } from "@/usage/usage.js";

export function useAnswerTime(view) {
  const asked = useRef(null);

  function end(status) {
    if (!asked.current) return;
    const { at, hadStockfish } = asked.current;
    asked.current = null;
    const waited = Math.round(performance.now() - at);
    if (status === "failed") return reportAnswer({ hadStockfish });
    reportAnswer(status === "answered" ? { ms: waited, hadStockfish } : { leftMs: waited, hadStockfish });
  }

  const follow = useEffectEvent(() => {
    const move = asked.current?.move;
    const status = view.tried?.includes(move) ? view.answers.get(move).status : "left";
    if (status !== "checking") end(status);
  });
  useLayoutEffect(() => follow(), [view]);

  const leave = useEffectEvent(() => end("left"));
  useEffect(() => {
    const onChange = () => document.visibilityState === "hidden" && leave();
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      leave();
    };
  }, []);

  return function startWaiting(move) {
    end("left");
    asked.current = { move, at: performance.now(), hadStockfish: download.get().isReady };
  };
}
