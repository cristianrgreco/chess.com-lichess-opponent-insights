import { useEffect, useState } from "react";
import { prefersStillness } from "@/motion.js";

const GLIDE_MS = 400;
const EACH_FRAME = 0.15;

export function useGliding(target, start = target) {
  const [shown, setShown] = useState(start);
  useEffect(() => {
    const end = performance.now() + (prefersStillness() ? 0 : GLIDE_MS);
    let frame = requestAnimationFrame(function glide() {
      const isThere = performance.now() >= end;
      setShown((current) => (isThere ? target : current + (target - current) * EACH_FRAME));
      if (!isThere) frame = requestAnimationFrame(glide);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}
