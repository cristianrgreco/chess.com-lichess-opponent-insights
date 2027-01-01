import { useCallback, useRef } from "react";
import { countUse } from "@/usage/usage.js";

export function useSeen(name, hasCounted = null) {
  return useCallback(
    (element) => {
      const observer = new IntersectionObserver(
        ([{ isIntersecting }]) => {
          if (!isIntersecting) return;
          if (!hasCounted?.current) countUse(name);
          if (hasCounted) hasCounted.current = true;
          observer.disconnect();
        },
        { threshold: 0.6 },
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [name, hasCounted],
  );
}

export const useSeenOnce = (name) => useSeen(name, useRef(false));
