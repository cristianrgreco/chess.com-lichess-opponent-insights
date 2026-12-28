import { useSyncExternalStore } from "react";

const TALL_WINDOW = "(min-height: 900px)";

export default function useTallWindow() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(TALL_WINDOW).matches);
}

function subscribe(onChange) {
  const query = window.matchMedia(TALL_WINDOW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
