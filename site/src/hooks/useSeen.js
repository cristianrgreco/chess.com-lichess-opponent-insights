import { useCallback } from "react";
import { countUse } from "@/usage/usage.js";

export function useSeen(name) {
  return useCallback(
    (element) => {
      const observer = new IntersectionObserver(
        ([{ isIntersecting }]) => {
          if (!isIntersecting) return;
          countUse(name);
          observer.disconnect();
        },
        { threshold: 0.6 },
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [name],
  );
}
