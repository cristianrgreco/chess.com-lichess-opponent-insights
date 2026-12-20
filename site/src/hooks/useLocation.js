import { useSyncExternalStore } from "react";

const MOVED = "aftermove:moved";
const readAddress = () => window.location.pathname + window.location.search + window.location.hash;

function subscribe(onChange) {
  const events = ["popstate", "hashchange", MOVED];
  events.forEach((event) => window.addEventListener(event, onChange));
  return () => events.forEach((event) => window.removeEventListener(event, onChange));
}

export function navigate(address) {
  window.history.pushState(null, "", address);
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event(MOVED));
}

export function useLocation() {
  const address = useSyncExternalStore(subscribe, readAddress);
  const { pathname, searchParams, hash } = new URL(address, window.location.origin);
  return { path: pathname, query: searchParams, hash };
}
