import { useEffect, useRef } from "react";
import { countUse } from "@/usage/usage.js";

const LOOKED_AT_MS = 1000;

export function useCountOnce(name, subject) {
  const counted = useRef(new Set());
  useEffect(() => {
    if (subject === null || counted.current.has(subject)) return undefined;
    const timer = setTimeout(() => {
      counted.current.add(subject);
      countUse(name);
    }, LOOKED_AT_MS);
    return () => clearTimeout(timer);
  }, [name, subject]);
}
