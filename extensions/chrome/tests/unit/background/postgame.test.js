import { vi } from "vitest";
import { answerCardRequests, findCard, stopAnalyses } from "@/background/postgame.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";

const ENGINE_CARD = { words: { title: "Level until move 52" } };
const toPayload = (game) => ({
  game: { site: "lichess", side: game.side, export: toLichessExport(game) },
  language: "en",
});
const payload = toPayload(finishedGame("missedMate"));
let offscreen;
let sendMessage;
let tabs;

beforeEach(() => {
  let isOpen = false;
  offscreen = {
    hasDocument: vi.fn(async () => isOpen),
    createDocument: vi.fn(async () => void (isOpen = true)),
    closeDocument: vi.fn(async () => void (isOpen = false)),
  };
  sendMessage = vi.fn(async () => ENGINE_CARD);
  tabs = { query: vi.fn(async () => []), sendMessage: vi.fn(async () => false) };
  vi.stubGlobal("chrome", { offscreen, tabs, runtime: { sendMessage, onMessage: { addListener: vi.fn() } } });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

test("opens the engine's page for one finished game, then closes it", async () => {
  expect(await findCard(payload)).toEqual(ENGINE_CARD);

  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
    action: "ANALYSE_FINISHED_GAME",
    payload: { ...payload, tabId: null },
  });
  expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
  expect(await offscreen.hasDocument()).toBe(false);
});

test("keeps the page open until every game is done", async () => {
  const answers = [Promise.withResolvers(), Promise.withResolvers()];
  sendMessage.mockReturnValueOnce(answers[0].promise).mockReturnValueOnce(answers[1].promise);
  const cards = [findCard(payload), findCard(payload)];

  answers[0].resolve(ENGINE_CARD);
  await cards[0];
  expect(offscreen.closeDocument).not.toHaveBeenCalled();
  answers[1].resolve(ENGINE_CARD);
  await cards[1];

  expect(offscreen.closeDocument).toHaveBeenCalledTimes(1);
});

test("opens only one page for games that end at the same time", async () => {
  await Promise.all([findCard(payload), findCard(payload), findCard(payload)]);

  expect(offscreen.createDocument).toHaveBeenCalledTimes(1);
  expect(await offscreen.hasDocument()).toBe(false);
});

test("stops at once when a game starts, and falls back to what the rules show", async () => {
  const answer = Promise.withResolvers();
  sendMessage.mockReturnValue(answer.promise);
  const card = findCard(payload);
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalled());

  await stopAnalyses();
  answer.resolve(ENGINE_CARD);

  expect(await offscreen.hasDocument()).toBe(false);
  expect((await card).hook.kind).toEqual("missedMate");
});

test("stops only the analysis of a page that goes away", async () => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;
  const answer = Promise.withResolvers();
  sendMessage.mockReturnValue(answer.promise);
  const [closed, open] = [findCard(payload, 1), findCard(payload, 2)];
  await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(2));

  listener({ action: "STOP_OWN_POSTGAME_ANALYSIS" }, { tab: { id: 1 } }, () => {});

  expect((await closed).hook.kind).toEqual("missedMate");
  expect(await offscreen.hasDocument()).toBe(true);
  answer.resolve(ENGINE_CARD);
  expect(await open).toEqual(ENGINE_CARD);
  expect(await offscreen.hasDocument()).toBe(false);
});

test("never opens the engine while a game is on in any tab", async () => {
  tabs.query.mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]);
  tabs.sendMessage.mockImplementation(async (id) => {
    if (id === 1) throw new Error("Nobody is listening");
    return id === 3;
  });

  expect((await findCard(payload)).hook.kind).toEqual("missedMate");
  expect(tabs.sendMessage).toHaveBeenCalledWith(3, { action: "IS_GAME_ON" });
  expect(offscreen.createDocument).not.toHaveBeenCalled();
});

test("doesn't wait long for a tab that never answers", async () => {
  tabs.query.mockResolvedValue([{ id: 1 }]);
  tabs.sendMessage.mockReturnValue(new Promise(() => {}));

  expect(await findCard(payload)).toEqual(ENGINE_CARD);
});

test("doesn't open the engine for a game that started while it was asking", async () => {
  const answer = Promise.withResolvers();
  tabs.query.mockResolvedValue([{ id: 1 }]);
  tabs.sendMessage.mockReturnValue(answer.promise);
  const card = findCard(payload);

  await stopAnalyses();
  answer.resolve(false);

  expect((await card).hook.kind).toEqual("missedMate");
  expect(offscreen.createDocument).not.toHaveBeenCalled();
});

test.each([
  ["has no answer", () => sendMessage.mockResolvedValue(null)],
  ["can't start", () => offscreen.createDocument.mockRejectedValue(new Error("No page"))],
])("falls back to what the rules of chess show when the engine %s", async (_, arrange) => {
  arrange();

  expect((await findCard(payload)).hook.kind).toEqual("missedMate");
});

test("doesn't wait for ever", async () => {
  vi.useFakeTimers();
  sendMessage.mockReturnValue(new Promise(() => {}));

  const card = findCard(payload);
  await vi.advanceTimersByTimeAsync(30_000);

  expect((await card).hook.kind).toEqual("missedMate");
  expect(offscreen.closeDocument).toHaveBeenCalledTimes(1);
  vi.useRealTimers();
});

test("never opens the engine for a game that isn't finished, or is very short", async () => {
  const unfinished = { ...payload.game.export, status: "started" };
  const short = { ...payload.game.export, moves: "e4 e5 Nf3" };

  for (const game of [unfinished, short]) {
    expect(await findCard({ ...payload, game: { ...payload.game, export: game } })).toBeNull();
  }
  expect(offscreen.createDocument).not.toHaveBeenCalled();
});

test("passes the engine's progress on to the page that asked", async () => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;

  listener({ action: "POSTGAME_PROGRESS", tabId: 7, read: 12, total: 40 }, {}, () => {});
  listener({ action: "POSTGAME_PROGRESS", tabId: null, read: 12, total: 40 }, {}, () => {});

  expect(tabs.sendMessage).toHaveBeenCalledExactlyOnceWith(7, { action: "POSTGAME_PROGRESS", read: 12, total: 40 });
});

test("answers the page, even when the game can't be read", async () => {
  answerCardRequests();
  const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;
  const ask = (message) => new Promise((resolve) => expect(listener(message, {}, resolve)).toBe(true));

  expect(listener({ action: "SOMETHING_ELSE" }, {}, () => {})).toBeUndefined();
  expect(listener({ action: "STOP_POSTGAME_ANALYSIS" }, {}, () => {})).toBeUndefined();
  expect(await ask({ action: "FIND_POSTGAME_CARD", payload: { game: { site: "lichess" } } })).toBeNull();
  expect(await ask({ action: "FIND_POSTGAME_CARD", payload })).toEqual(ENGINE_CARD);
});
