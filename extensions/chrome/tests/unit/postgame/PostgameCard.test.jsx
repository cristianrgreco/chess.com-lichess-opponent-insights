import { act, render } from "@testing-library/react";
import { vi } from "vitest";
import { createText } from "@site/text/index.js";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";
import { createEvent } from "../chrome-event.js";

const READING = { isReading: true };

async function renderOutline(language) {
  const onMessage = createEvent();
  vi.resetModules();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("chrome", {
    i18n: createI18n(language),
    runtime: { onMessage },
  });
  const { default: PostgameCard } = await import("@/postgame/components/PostgameCard.jsx");
  const { container, unmount } = render(<PostgameCard card={READING} site="chesscom" />);
  const tell = (progress) => act(() => onMessage.tell({ action: "POSTGAME_PROGRESS", ...progress }));
  const shown = () => [
    container.querySelector("h2").textContent,
    container.querySelector(".ca_postgame__step").textContent,
    container.querySelector(".ca_postgame__progress span").style.width,
  ];
  const counted = () => container.querySelector(".ca_postgame__looked").textContent;
  return { tell, shown, counted, unmount };
}

const COUNTS = { en: "3.81", ru: "3,81" };
const TITLES = {
  en: { game: "Reading your game", move: "Reading move 20" },
  ru: { game: "Разбираем партию", move: "Разбираем ход 20" },
};
const AHEAD = { en: "moves ahead", ru: "ходов вперёд" };

test.each(LANGUAGES)("says how far Stockfish has got, in the website's words, in %s", async (language) => {
  const website = createText(language).t;
  const titles = TITLES[language];
  const ahead = AHEAD[language];
  const { tell, shown, counted } = await renderOutline(language);
  const starting = shown();
  expect(counted()).toEqual("");

  const all = [
    { read: 25, total: 57, move: null, movesAhead: null, share: 0.091 },
    { read: 57, total: 57, move: null, movesAhead: 7, share: 0.4 },
    { read: 57, total: 57, move: 20, movesAhead: 9, share: 0.65 },
    { read: 57, total: 57, move: 20, movesAhead: 10, share: 0.8, looked: 3_810_000 },
  ].map((progress) => {
    tell(progress);
    return shown();
  });

  expect([starting[0], starting[2]]).toEqual([titles.game, "0%"]);
  expect(all).toEqual([
    [titles.game, website("readingMove", { move: 12, total: 28 }), "9%"],
    [titles.game, `7 ${ahead}`, "40%"],
    [titles.move, `9 ${ahead}`, "65%"],
    [titles.move, `10 ${ahead}`, "80%"],
  ]);
  expect(website("checkingMove", { move: 20 })).toEqual(titles.move);
  expect(website("movesAhead", { movesAhead: 10 })).toContain(`10 ${ahead}`);
  expect(counted()).toEqual(website("lookedAt", { looked: COUNTS[language] }));
});

test("goes away without an error when the extension was updated while it read the game", async () => {
  const { unmount } = await renderOutline("en");

  vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);

  expect(unmount).not.toThrow();
});
