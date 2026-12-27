import { act } from "react";
import { screen } from "@testing-library/react";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { sharesRead } from "@/library/store.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

const batchOf = ({ toRead = [], read = 0, isNew = true, id = 1 }) => ({
  id,
  toRead,
  read,
  total: toRead.length + read,
  isNew,
});
const show = (batch, hasFailed = false) => <ReadingStatus library={{ batch: batchOf(batch), hasFailed }} />;
const status = () => screen.queryByRole("status");
const filled = () => Number(screen.getByRole("progressbar").firstChild.style.scale.split(" ")[0]);

beforeEach(() => sharesRead.set(new Map()));

test.each([
  [{ toRead: ["a"] }, "1 new game"],
  [{ toRead: ["a", "b"] }, "0 of 2 new games analysed"],
  [{ toRead: ["a"], read: 29, isNew: false }, "29 of 30 games analysed"],
  [{ toRead: ["a"], isNew: false }, "1 game"],
])("says how many games are left to analyse: %j", (batch, text) => {
  renderInEnglish(show(batch));

  expect(status()).toHaveTextContent(`Analysing your games${text}`);
});

test("shows nothing when every game was read before", () => {
  renderInEnglish(show({}));

  expect(status()).toBeNull();
});

test("says when Stockfish couldn't start", () => {
  renderInEnglish(show({ toRead: ["a"] }, true));

  expect(status()).not.toHaveTextContent("Analysing your games");
  expect(screen.queryByRole("progressbar")).toBeNull();
});

test("fills the bar with Stockfish's progress, and never empties it when another game arrives", () => {
  const { rerender } = renderInEnglish(show({ toRead: ["a"] }));
  expect(filled()).toEqual(0);
  act(() => sharesRead.set(new Map([["a", 0.5]])));
  expect(filled()).toEqual(0.5);

  rerender(show({ toRead: ["a", "b"] }));
  expect(filled()).toEqual(0.5);

  act(() => sharesRead.set(new Map([["b", 0.25]])));
  rerender(show({ toRead: ["b"], read: 1 }));
  expect(filled()).toEqual(0.625);
});

test("starts the bar again for older games", () => {
  const { rerender } = renderInEnglish(show({ toRead: ["a"], read: 9, isNew: false }));
  expect(filled()).toEqual(0.9);

  rerender(show({ toRead: ["a", "b"], isNew: false, id: 2 }));

  expect(filled()).toEqual(0);
});

test("leaves once the last game is read", () => {
  renderInEnglish(show({ read: 2 }));

  expect(filled()).toEqual(1);
  expect(status()).toHaveClass("reading-status--done");
});
