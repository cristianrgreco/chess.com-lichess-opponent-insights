import { useSyncExternalStore } from "react";
import { encodeGame } from "@insights/handoff.js";
import { passing } from "@/storage/browser-storage.js";

const MOVED = "site:moved";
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

export function redirect(address) {
  window.history.replaceState(null, "", address);
  window.dispatchEvent(new Event(MOVED));
}

export function replaceQuery(changes) {
  const { pathname, searchParams, hash } = new URL(window.location.href);
  for (const [name, value] of Object.entries(changes)) {
    if (value) searchParams.set(name, value);
    else searchParams.delete(name);
  }
  const query = searchParams.size ? `?${searchParams}` : "";
  redirect(`${pathname}${query}${hash}`);
}

export function dropFlags(names) {
  const { pathname, search, hash } = window.location;
  const flags = new URLSearchParams(hash.slice(1));
  if (!names.some((name) => flags.has(name))) return;
  names.forEach((name) => flags.delete(name));
  window.history.replaceState(null, "", `${pathname}${search}${flags.size ? `#${flags}` : ""}`);
}

export const addressOf = (game) => `/${game.site}/${game.id}#${encodeGame(game)}`;

const GAMES_QUERY = "games-query";
export const rememberGamesQuery = () => passing.set(GAMES_QUERY, window.location.search);
export const gamesAddress = () => `/games${passing.get(GAMES_QUERY) ?? ""}`;

export function useLocation() {
  const address = useSyncExternalStore(subscribe, readAddress);
  const { pathname, searchParams, hash } = new URL(address, window.location.origin);
  return { path: pathname, query: searchParams, hash };
}
