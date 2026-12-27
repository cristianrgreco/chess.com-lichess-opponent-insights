import { act, render } from "@testing-library/react";
import { vi } from "vitest";
import { createText } from "@site/text/index.js";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";

const READING = { isReading: true };

async function renderOutline(language) {
  const listeners = new Set();
  vi.resetModules();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("chrome", {
    i18n: createI18n(language),
    runtime: {
      onMessage: {
        addListener: (listener) => listeners.add(listener),
        removeListener: (listener) => listeners.delete(listener),
      },
    },
  });
  const { default: PostgameCard } = await import("@/postgame/components/PostgameCard.jsx");
  const { container } = render(<PostgameCard card={READING} site="chesscom" />);
  const tell = (progress) =>
    act(() => listeners.forEach((listener) => listener({ action: "POSTGAME_PROGRESS", ...progress })));
  const shown = () => [
    container.querySelector(".ca_postgame__step").textContent,
    container.querySelector(".ca_postgame__progress span").style.width,
  ];
  const counted = () => container.querySelector(".ca_postgame__looked").textContent;
  return { tell, shown, counted };
}

const COUNTS = { en: "3.81", ru: "3,81" };

test.each(LANGUAGES)("says how far Stockfish has got, in the website's words, in %s", async (language) => {
  const website = createText(language).t;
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

  expect(starting[1]).toEqual("0%");
  expect(all).toEqual([
    [website("readingMove", { move: 12, total: 28 }), "9%"],
    [website("movesAhead", { movesAhead: 7 }), "40%"],
    [website("moveAhead", { move: 20, movesAhead: 9 }), "65%"],
    [website("moveAhead", { move: 20, movesAhead: 10 }), "80%"],
  ]);
  expect(counted()).toEqual(website("lookedAt", { looked: COUNTS[language] }));
});
