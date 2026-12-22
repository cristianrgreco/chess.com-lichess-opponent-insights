import { useEffect, useRef } from "react";
import { countUse } from "@/usage/usage.js";

export function useSeen(name) {
  const element = useRef(null);
  useEffect(() => {
    if (!element.current) return undefined;
    const observer = new IntersectionObserver(
      ([{ isIntersecting }]) => {
        if (!isIntersecting) return;
        countUse(name);
        observer.disconnect();
      },
      { threshold: 0.6 },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [name]);
  return element;
}
