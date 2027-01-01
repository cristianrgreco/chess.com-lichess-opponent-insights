import { readStored, store } from "@/shared/storage.js";

const KEPT_CARDS = "keptCards";
const MOST_KEPT = 10;

const gameKey = ({ site, id, side }, language) => `${[site, id, side, language].join(" ")} `;
const keyOf = (game, language) => gameKey(game, language) + game.moves.map(({ uci }) => uci).join(" ");

const readKept = () => readStored("session", KEPT_CARDS, []);

export const letPagesReadKeptCards = () =>
  chrome.storage.session?.setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" });

export async function findKeptCard(game, language) {
  const key = keyOf(game, language);
  return (await readKept()).find((kept) => kept.key === key)?.card ?? null;
}

export async function findKeptCardByNumber(game, language) {
  const start = gameKey(game, language);
  return (await readKept()).find(({ key }) => key.startsWith(start))?.card ?? null;
}

export async function keepCard(game, language, card) {
  const key = keyOf(game, language);
  const others = (await readKept()).filter((kept) => kept.key !== key);
  await store("session", KEPT_CARDS, [{ key, card }, ...others].slice(0, MOST_KEPT));
}
