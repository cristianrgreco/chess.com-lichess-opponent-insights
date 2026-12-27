import { act, render } from "@testing-library/react";
import { vi } from "vitest";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";

const READING = { isReading: true };

async function renderOutline(language) {
  const listeners = new Set();
  vi.resetModules();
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
  return { tell, shown };
}

const STEPS = {
  en: ["Starting Stockfish", "Move 12 of 38", "Checking 6 moves", "Checking 2 moves", "Checking 1 move"],
  ru: ["Запускаем Stockfish", "Ход 12 из 38", "Проверяем 6 ходов", "Проверяем 2 хода", "Проверяем 1 ход"],
};

test.each(LANGUAGES)("says how far Stockfish has got in %s", async (language) => {
  const { tell, shown } = await renderOutline(language);
  const all = [shown()];

  for (const progress of [
    { read: 23, total: 76, checking: 0, share: 0.091 },
    { read: 76, total: 76, checking: 6, share: 0.4 },
    { read: 76, total: 76, checking: 2, share: 0.65 },
    { read: 76, total: 76, checking: 1, share: 0.8 },
  ]) {
    tell(progress);
    all.push(shown());
  }

  expect(all.map(([text]) => text)).toEqual(STEPS[language]);
  expect(all.map(([, width]) => width)).toEqual(["0%", "9%", "40%", "65%", "80%"]);
});
