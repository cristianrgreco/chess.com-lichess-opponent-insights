import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { POINTED } from "@site/board/colours.js";
import { createText } from "@site/text/index.js";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";
import { createEvent } from "../chrome-event.js";

const READING = { isReading: true };

async function renderOutline(language, card = READING) {
  const onMessage = createEvent();
  vi.resetModules();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("chrome", {
    i18n: createI18n(language),
    runtime: { id: "extension", onMessage },
  });
  const { default: PostgameCard } = await import("@/postgame/components/PostgameCard.jsx");
  const { container, unmount } = render(<PostgameCard card={card} site="chesscom" />);
  const tell = (progress) => act(() => onMessage.tell({ action: "POSTGAME_PROGRESS", ...progress }));
  const shown = () => [
    container.querySelector("h2").textContent,
    container.querySelector(".ca_postgame__step").textContent,
    container.querySelector(".ca_postgame__progress span").style.width,
  ];
  const counted = () => container.querySelector(".ca_postgame__looked").textContent;
  return { tell, shown, counted, unmount };
}

test("keeps the outline when it opens on a page left open while the extension was updated", async () => {
  const { default: PostgameCard } = await import("@/postgame/components/PostgameCard.jsx");
  vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);

  render(<PostgameCard card={{ ...READING, isOpening: true }} site="lichess" />);

  expect(screen.getByRole("heading")).toHaveTextContent("Reading your game");
});

test("doesn't say that Stockfish is starting before it does", async () => {
  const { shown } = await renderOutline("en", { ...READING, isOpening: true });

  expect(shown()).toEqual(["Reading your game", "\u00a0", "0%"]);
});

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

const CARD = {
  words: {
    title: "Down from move 14",
    text: "14.Bxa6 leaves your queen on c2. You played O-O.",
    button: "See move 14",
  },
  position: "r3k2r/5ppp/B1nqpnb1/3p4/1p1P4/1PP1PN2/2QN1PPP/R4RK1 b kq - 0 14",
  played: { uci: "d3a6", tone: "bad" },
  arrow: { uci: "g6c2", tone: "bad" },
  side: "white",
  colours: ["#ffffff", "#000000"],
  address: "https://chessgameinsights.com/chesscom/1",
};
const NEXT_CARD = { ...CARD, address: "https://chessgameinsights.com/chesscom/2" };

async function renderCard() {
  vi.resetModules();
  vi.stubGlobal("chrome", { i18n: createI18n("en") });
  const { default: PostgameCard } = await import("@/postgame/components/PostgameCard.jsx");
  const { container, rerender } = render(<PostgameCard card={CARD} site="chesscom" />);
  const pointed = () =>
    Array.from(container.querySelectorAll(`[fill="${POINTED}"]`), (square) =>
      ["x", "y"].map((name) => Number(square.getAttribute(name))),
    );
  const lit = () => Array.from(container.querySelectorAll(".ca_move--lit"), ({ textContent }) => textContent);
  return { container, pointed, lit, showCard: (card) => rerender(<PostgameCard card={card} site="chesscom" />) };
}

test("opens the website once for a double-click, also when its first click closed Rate us there", async () => {
  await renderCard();
  const link = screen.getByRole("link", { name: "See move 14" });

  expect(fireEvent.click(link, { detail: 1 })).toBe(true);
  expect(fireEvent.click(link, { detail: 2 })).toBe(false);
});

describe("pointing at a move in the sentence", () => {
  test("shows where it goes on the board, until the pointer leaves", async () => {
    const { pointed } = await renderCard();
    expect(pointed()).toEqual([]);

    fireEvent.pointerEnter(screen.getByText("14.Bxa6"));
    expect(pointed()).toEqual([[0, 2]]);

    fireEvent.pointerLeave(screen.getByText("14.Bxa6"));
    expect(pointed()).toEqual([]);

    fireEvent.pointerEnter(screen.getByText("c2"));
    expect(pointed()).toEqual([[2, 6]]);
  });

  test("lights up only the move that the player points at, and keeps it after a tap", async () => {
    const { pointed, lit } = await renderCard();
    const move = screen.getByText("14.Bxa6");

    fireEvent.pointerEnter(move, { pointerType: "mouse" });
    expect(lit()).toEqual(["14.Bxa6"]);
    fireEvent.pointerLeave(move, { pointerType: "mouse" });
    expect(lit()).toEqual([]);

    fireEvent.pointerDown(move, { pointerType: "touch" });
    fireEvent.pointerLeave(move, { pointerType: "touch" });
    expect([lit(), pointed()]).toEqual([["14.Bxa6"], [[0, 2]]]);
    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    expect([lit(), pointed()]).toEqual([[], []]);
  });

  test("marks only the words whose square is certain, and changes none", async () => {
    const { container } = await renderCard();

    expect(Array.from(container.querySelectorAll(".ca_move"), ({ textContent }) => textContent)).toEqual([
      "14.Bxa6",
      "c2",
    ]);
    expect(container.querySelector("p").textContent).toEqual(CARD.words.text);
  });

  test("forgets the square when the next game's card takes its place", async () => {
    const { pointed, showCard } = await renderCard();
    fireEvent.pointerEnter(screen.getByText("c2"));

    showCard(NEXT_CARD);

    expect(pointed()).toEqual([]);
  });
});
