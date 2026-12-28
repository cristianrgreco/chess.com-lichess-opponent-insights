import { useEffect, useState } from "react";

const SHORTEST_DELAY_MS = 100;

export default function useSparePlace(usualPlace, sparePlace) {
  const [usesSpare, setUsesSpare] = useState(false);

  useEffect(() => {
    const covered = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(({ target, isVisible }) => covered.set(target, isVisible === false));
        if (!covered.get(sparePlace.current)) setUsesSpare(covered.get(usualPlace.current));
      },
      { trackVisibility: true, delay: SHORTEST_DELAY_MS },
    );
    observer.observe(usualPlace.current);
    observer.observe(sparePlace.current);
    return () => observer.disconnect();
  }, [usualPlace, sparePlace]);

  return usesSpare;
}
