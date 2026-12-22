import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { createFactCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";
import { FINISHED_GAMES, toLichessExport } from "../../finished-games.js";

const DATA = path.resolve(import.meta.dirname, "../../e2e/data");
const LONGEST_ENGINE_CARDS = JSON.parse(readFileSync(path.join(DATA, "longest-engine-cards.json"), "utf8"));
const COLOURS = ["#fff", "#000"];
const TIMEOUT_MS = 60_000;

const createCard = (game) =>
  game.engineCard ?? createFactCard(readGame({ site: "lichess", side: game.side, export: toLichessExport(game) }));

async function readCards(language) {
  vi.resetModules();
  vi.stubGlobal("chrome", { i18n: createI18n(language) });
  const { default: PostgameCard } = await import("@/postgame/components/PostgameCard.jsx");
  const cards = [
    ...FINISHED_GAMES.map(createCard),
    ...LONGEST_ENGINE_CARDS.filter((card) => card.language === language),
  ];
  return cards.map((card) => {
    const { container, unmount } = render(
      <PostgameCard card={{ ...card, colours: COLOURS }} site="lichess" stacks="when-long" />,
    );
    const [title, text, button] = ["h2", "p", ".ca_button"].map((part) => container.querySelector(part).textContent);
    const stacked = container.querySelector(".ca_postgame--stacked") !== null;
    unmount();
    return { title, text, button, stacked };
  });
}

test.each(LANGUAGES)(
  "the e2e tests measure what every kind of card says now in %s",
  { timeout: TIMEOUT_MS },
  async (language) => {
    const cards = await readCards(language);

    await expect(`${JSON.stringify(cards, null, 2)}\n`).toMatchFileSnapshot(
      path.join(DATA, "card-texts", `${language}.json`),
    );
  },
);
