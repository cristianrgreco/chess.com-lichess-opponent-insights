import { vi } from "vitest";
import { WITHOUT_STOCKFISH } from "@site/usage/contract.js";
import { answerCardRequests, findCard } from "@/background/postgame.js";
import { findKeptCardByNumber } from "@/postgame/kept-cards.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";
import { createStorageArea } from "../chrome-storage.js";

const ENGINE_CARD = { words: { title: "Level until move 52" }, address: "https://example.com/1#card=stockfish" };
const SHOWN_CARD = { ...ENGINE_CARD, address: `${ENGINE_CARD.address}&version=1.10.0` };
const [STOPPED, SLOW, FAILED] = WITHOUT_STOCKFISH;
const whyWithoutStockfish = ({ address }) => new URLSearchParams(new URL(address).hash).get("why");
const toPayload = (game) => ({
  game: { site: "lichess", side: game.side, export: toLichessExport(game) },
  language: "en",
});
const payload = toPayload(finishedGame("closeWin"));
const PAGE = { tabId: 7, documentId: "game" };
const NEXT_PAGE = { tabId: 7, documentId: "next game" };
const OTHER_TAB = { tabId: 8, documentId: "other game" };
const sentFrom = ({ tabId, documentId }) => ({ tab: { id: tabId }, documentId });
const told = () => tabs.sendMessage.mock.calls.map(([tabId, { action }, options]) => [tabId, action, options]);
let offscreen;
let sendMessage;
let tabs;

beforeEach(() => {
  let isOpen = false;
  offscreen = {
    Reason: { BLOBS: "BLOBS", WORKERS: "WORKERS" },
    hasDocument: vi.fn(async () => isOpen),
    createDocument: vi.fn(async () => void (isOpen = true)),
    closeDocument: vi.fn(async () => void (isOpen = false)),
  };
  sendMessage = vi.fn(async () => ENGINE_CARD);
  tabs = { sendMessage: vi.fn(async () => {}) };
  const getManifest = () => ({ version: "1.10.0" });
  vi.stubGlobal("chrome", {
    offscreen,
    tabs,
    storage: { session: createStorageArea() },
    runtime: { sendMessage, getManifest, onMessage: { addListener: vi.fn() } },
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test.each([
  ["workers", { BLOBS: "BLOBS", WORKERS: "WORKERS" }, "WORKERS"],
  ["blobs before Chrome 113, which has no reason for workers", { BLOBS: "BLOBS" }, "BLOBS"],
])("opens the engine's page for its %s", async (_, Reason, reason) => {
  offscreen.Reason = Reason;

  await findCard(payload, PAGE);

  expect(offscreen.createDocument).toHaveBeenCalledWith(expect.objectContaining({ reasons: [reason] }));
});

test("opens the engine's page for one finished game, then closes it", async () => {
  expect(await findCard(payload, PAGE)).toEqual(SHOWN_CARD);

  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
    action: "ANALYSE_FINISHED_GAME",
    payload: { ...payload, page: PAGE },
  });
  expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
  expect(await offscreen.hasDocument()).toBe(false);
});

test("says that it's reading the game only when it opens the engine's page", async () => {
  await findCard(payload, PAGE);
  expect(told()).toEqual([[7, "POSTGAME_READING", { documentId: "game" }]]);

  await findCard(payload, PAGE);
  await findCard(toPayload(finishedGame("missedMate")), PAGE);
  expect(told()).toHaveLength(1);
});

test("shows a missed checkmate at once, with the link of a card from Stockfish", async () => {
  const card = await findCard(toPayload(finishedGame("missedMate")), PAGE);

  expect(card.hook.kind).toEqual("missedMate");
  expect(card.address).toMatch(/&card=stockfish&from=card&version=1\.10\.0$/);
  expect(offscreen.createDocument).not.toHaveBeenCalled();
  expect(sendMessage).not.toHaveBeenCalled();
});

test("reads the same game only once", async () => {
  expect(await findCard(payload, PAGE)).toEqual(SHOWN_CARD);
  expect(await findCard(payload, PAGE)).toEqual(SHOWN_CARD);

  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
});

test("keeps the card of a missed checkmate too, so that a reload shows it at once", async () => {
  const game = finishedGame("missedMate");
  const card = await findCard(toPayload(game), PAGE);

  const kept = await findKeptCardByNumber({ site: "lichess", id: toLichessExport(game).id, side: game.side }, "en");

  expect(kept).toEqual(card);
});

test("reads a game again when Stockfish couldn't finish it", async () => {
  sendMessage.mockResolvedValueOnce(null);
  expect(whyWithoutStockfish(await findCard(payload, PAGE))).toEqual(FAILED);

  expect(await findCard(payload, PAGE)).toEqual(SHOWN_CARD);
});

test("never starts the engine when the next game starts while it looks for a kept card", async () => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;
  const kept = Promise.withResolvers();
  chrome.storage.session.get = () => kept.promise;
  const card = findCard(payload, PAGE);

  listener({ action: "STOP_POSTGAME_ANALYSIS" }, sentFrom(PAGE), () => {});
  kept.resolve({});

  expect(whyWithoutStockfish(await card)).toEqual(STOPPED);
  expect(offscreen.createDocument).not.toHaveBeenCalled();
  expect(told()).toEqual([]);
});

test("keeps the page open until every game is done", async () => {
  const answers = [Promise.withResolvers(), Promise.withResolvers()];
  sendMessage.mockReturnValueOnce(answers[0].promise).mockReturnValueOnce(answers[1].promise);
  const cards = [findCard(payload, PAGE), findCard(payload, PAGE)];

  answers[0].resolve(ENGINE_CARD);
  await cards[0];
  expect(offscreen.closeDocument).not.toHaveBeenCalled();
  answers[1].resolve(ENGINE_CARD);
  await cards[1];

  expect(offscreen.closeDocument).toHaveBeenCalledTimes(1);
});

test("opens only one page for games that end at the same time", async () => {
  await Promise.all([findCard(payload, PAGE), findCard(payload, PAGE), findCard(payload, PAGE)]);

  expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
  expect(await offscreen.hasDocument()).toBe(false);
});

test.each([
  ["another tab", OTHER_TAB],
  ["the same tab, when Back leaves one game for another", NEXT_PAGE],
])("stops only the analysis of the page that asks, and not one in %s", async (_, otherPage) => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;
  const answer = Promise.withResolvers();
  sendMessage.mockReturnValue(answer.promise);
  const [closed, open] = [findCard(payload, PAGE), findCard(payload, otherPage)];
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(2));

  listener({ action: "STOP_POSTGAME_ANALYSIS" }, sentFrom(PAGE), () => {});

  expect((await closed).hook.kind).toEqual("closeWin");
  expect(whyWithoutStockfish(await closed)).toEqual(STOPPED);
  expect(await offscreen.hasDocument()).toBe(true);
  answer.resolve(ENGINE_CARD);
  expect(await open).toEqual(SHOWN_CARD);
  expect(await offscreen.hasDocument()).toBe(false);
});

test.each([
  ["has no answer", () => sendMessage.mockResolvedValue(null)],
  ["can't start", () => offscreen.createDocument.mockRejectedValue(new Error("No page"))],
])("falls back to what the rules of chess show when the engine %s", async (_, arrange) => {
  arrange();
  const card = await findCard(payload, PAGE);

  expect(card.hook.kind).toEqual("closeWin");
  expect(card.address).toContain("&card=rules");
  expect(card.address).toContain("&version=1.10.0");
  expect(whyWithoutStockfish(card)).toEqual(FAILED);
});

test("waits four minutes for a slow computer, but not for ever", async () => {
  vi.useFakeTimers();
  sendMessage.mockReturnValue(new Promise(() => {}));

  const card = findCard(payload, PAGE);
  await vi.advanceTimersByTimeAsync(239_000);
  expect(offscreen.closeDocument).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1_000);

  expect((await card).hook.kind).toEqual("closeWin");
  expect(whyWithoutStockfish(await card)).toEqual(SLOW);
  expect(offscreen.closeDocument).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

test("never opens the engine for a game that isn't finished, or is very short", async () => {
  const unfinished = { ...payload.game.export, status: "started" };
  const short = { ...payload.game.export, moves: "e4 e5 Nf3" };

  for (const game of [unfinished, short]) {
    expect(await findCard({ ...payload, game: { ...payload.game, export: game } }, PAGE)).toBeNull();
  }
  expect(told()).toEqual([]);
  expect(offscreen.createDocument).not.toHaveBeenCalled();
});

test("passes the engine's progress on to the page that asked", async () => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;

  listener({ action: "POSTGAME_PROGRESS", page: PAGE, read: 12, total: 40 }, {}, () => {});

  expect(tabs.sendMessage).toHaveBeenCalledExactlyOnceWith(
    7,
    { action: "POSTGAME_PROGRESS", read: 12, total: 40 },
    { documentId: "game" },
  );
});

test("answers the page, even when the game can't be read", async () => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;
  const ask = (message) => new Promise((resolve) => expect(listener(message, sentFrom(PAGE), resolve)).toBe(true));

  expect(listener({ action: "SOMETHING_ELSE" }, {}, () => {})).toBeUndefined();
  expect(listener({ action: "STOP_POSTGAME_ANALYSIS" }, sentFrom(PAGE), () => {})).toBeUndefined();
  expect(await ask({ action: "FIND_POSTGAME_CARD", payload: { game: { site: "lichess" } } })).toBeNull();
  expect(await ask({ action: "FIND_POSTGAME_CARD", payload })).toEqual(SHOWN_CARD);
});
