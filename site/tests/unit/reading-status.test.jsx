import { act } from "react";
import { fireEvent, screen } from "@testing-library/react";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { download } from "@/engine/download.js";
import { readAgain } from "@/library/background-reading.js";
import { sharesRead } from "@/library/store.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/library/background-reading.js", () => ({ readAgain: vi.fn() }));

const batchOf = ({ toRead = [], read = 0, isNew = true, id = 1 }) => ({
  id,
  toRead,
  read,
  total: toRead.length + read,
  isNew,
});
const show = (batch, engineProblem = null) => <ReadingStatus library={{ batch: batchOf(batch), engineProblem }} />;
const receive = (share) => act(() => download.set({ share, isReady: false }));
const finishDownload = () => act(() => download.set({ share: null, isReady: true }));
const status = () => screen.queryByRole("status");
const filled = () => Number(screen.getByRole("progressbar").firstChild.style.scale.split(" ")[0]);

beforeEach(() => {
  sharesRead.set(new Map());
  download.set({ share: null, isReady: false });
});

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
  renderInEnglish(show({ toRead: ["a"] }, "engine"));

  expect(status()).toHaveTextContent(/^The engine couldn’t startThis browser may be too old/);
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

test("offers another try when Stockfish couldn't be downloaded", () => {
  renderInEnglish(show({ toRead: ["a"] }, "download"));
  expect(status()).toHaveTextContent("Couldn’t download Stockfish");
  expect(screen.queryByRole("progressbar")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(readAgain).toHaveBeenCalledOnce();
});

test("counts the download as much as one game, and never moves the bar back", () => {
  const { rerender } = renderInEnglish(show({ toRead: ["a", "b", "c"], isNew: false }));
  expect(status()).toHaveTextContent("0 of 3 games analysed");

  receive(0.5);
  expect(status()).toHaveTextContent("Downloading Stockfish: 0.92 MB");
  expect(filled()).toEqual(0.125);

  rerender(show({ toRead: ["a", "b", "c", "d"], isNew: false }));
  expect(filled()).toEqual(0.125);

  finishDownload();
  expect(status()).toHaveTextContent("0 of 4 games analysed");
  expect(filled()).toEqual(0.2);

  act(() => sharesRead.set(new Map([["a", 0.5]])));
  expect(filled()).toBeCloseTo(0.3);
});

test("only reads out that it's downloading, and not each number", () => {
  renderInEnglish(show({ toRead: ["a"] }));
  receive(0.5);

  expect(screen.getByText("0.92 MB")).toHaveAttribute("aria-hidden", "true");
});

test("leaves the download out of the next games' bar", () => {
  const { rerender } = renderInEnglish(show({ toRead: ["a"] }));
  receive(0.5);
  finishDownload();
  expect(filled()).toEqual(0.5);

  rerender(show({ toRead: ["b"], id: 2 }));

  expect(filled()).toEqual(0);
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
