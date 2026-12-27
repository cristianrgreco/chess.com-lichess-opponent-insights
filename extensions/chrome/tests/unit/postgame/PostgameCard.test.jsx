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

const STEPS = {
  en: ["Starting Stockfish", "Move 12 of 28", "Checking 6 moves", "Checking 2 moves", "Checking 1 move"],
  ru: ["Запускаем Stockfish", "Ход 12 из 28", "Проверяем 6 ходов", "Проверяем 2 хода", "Проверяем 1 ход"],
};

test.each(LANGUAGES)("says how far Stockfish has got in %s", async (language) => {
  const { tell, shown } = await renderOutline(language);
  const all = [shown()];

  for (const progress of [
    { read: 25, total: 57, checking: 0, share: 0.091 },
    { read: 57, total: 57, checking: 6, share: 0.4 },
    { read: 57, total: 57, checking: 2, share: 0.65 },
    { read: 57, total: 57, checking: 1, share: 0.8 },
  ]) {
    tell(progress);
    all.push(shown());
  }

  expect(all.map(([text]) => text)).toEqual(STEPS[language]);
  expect(all.map(([, width]) => width)).toEqual(["0%", "9%", "40%", "65%", "80%"]);
});

const COUNTS = { en: "3.81", ru: "3,81" };

test.each(LANGUAGES)("counts the positions in the website's words in %s", async (language) => {
  const { tell, counted } = await renderOutline(language);
  expect(counted()).toEqual("");

  tell({ read: 57, total: 57, checking: 2, share: 0.78, looked: 3_810_000 });

  expect(counted()).toEqual(createText(language).t("lookedAt", { looked: COUNTS[language] }));
});
