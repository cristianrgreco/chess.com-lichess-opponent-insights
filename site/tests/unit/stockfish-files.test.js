// @vitest-environment node

import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { SCRIPT, WASM, WASM_BYTES } from "@/engine/stockfish-address.js";

const pathOf = (address) => path.join(import.meta.dirname, "../../public", address);

let files;
let problems;
let download;
const answerWith = (answer) => vi.stubGlobal("fetch", vi.fn(answer));
const asked = () => fetch.mock.calls.map(([address]) => address);

beforeEach(async () => {
  vi.resetModules();
  files = await import("@/engine/stockfish-files.js");
  problems = await import("@/engine/download.js");
  ({ download } = problems);
});
afterEach(() => vi.unstubAllGlobals());

test.each([SCRIPT, WASM])("%s is among the website's files", (address) => {
  expect(existsSync(pathOf(address))).toBe(true);
});

test("knows how large Stockfish is, because the browser only says how much has arrived", () => {
  expect(statSync(pathOf(WASM)).size).toEqual(WASM_BYTES);
});

test("downloads Stockfish once, however many ask for it, and the small file first", async () => {
  answerWith(async (address) => new Response(address));
  files.prepareStockfish();

  const [first, second] = await Promise.all([files.downloadStockfish(), files.downloadStockfish()]);

  expect(asked()).toEqual([SCRIPT, WASM]);
  expect(await first.text()).toEqual(WASM);
  expect(second).toBe(first);
});

test.each([
  ["a dropped connection", () => Promise.reject(new TypeError("Failed to fetch")), "Failed to fetch"],
  ["an answer that isn't the file", async () => new Response("", { status: 403 }), "403"],
])("forgets %s, so the next one to ask downloads it again", async (_, answer, message) => {
  answerWith(answer);
  await files.prepareStockfish();
  const failure = await files.downloadStockfish().catch((err) => err);
  expect(failure.message).toMatch(message);
  expect(problems.engineProblemOf(failure)).toEqual("download");
  expect(download.get()).toEqual({ share: null, isReady: false });

  answerWith(async (address) => new Response(address));
  const wasm = await files.downloadStockfish();

  expect(await wasm.text()).toEqual(WASM);
});

describe("while Stockfish arrives", () => {
  let send;
  let sent;
  const arrive = async (share) => {
    const part = new Uint8Array(Math.round(share * WASM_BYTES));
    sent += part.length;
    send.enqueue(part);
    await vi.advanceTimersByTimeAsync(1);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sent = 0;
    const body = new ReadableStream({
      start(controller) {
        send = controller;
      },
    });
    answerWith(async (address) => new Response(address === WASM ? body : address));
  });
  afterEach(() => vi.useRealTimers());

  test("says how much has arrived, once it has taken a moment", async () => {
    const done = files.downloadStockfish();
    await arrive(0.25);
    expect(download.get().share).toBeNull();

    await vi.advanceTimersByTimeAsync(300);
    expect(download.get()).toEqual({ share: expect.closeTo(0.25), isReady: false });
    await arrive(0.5);
    expect(download.get().share).toBeCloseTo(0.75);

    await arrive(0.25);
    send.close();
    const wasm = await done;
    expect([wasm.size, wasm.type]).toEqual([sent, "application/wasm"]);
    expect(download.get()).toEqual({ share: null, isReady: true });
  });

  test("says nothing about a quick download", async () => {
    const shares = [];
    download.subscribe(() => shares.push(download.get().share));
    const done = files.downloadStockfish();
    await arrive(1);
    send.close();
    await done;
    await vi.advanceTimersByTimeAsync(1000);

    expect(shares).toEqual([null]);
  });

  test("stops saying it when the line drops", async () => {
    const done = files.downloadStockfish().catch((err) => err);
    await arrive(0.25);
    await vi.advanceTimersByTimeAsync(300);
    send.error(new TypeError("network error"));

    expect(problems.engineProblemOf(await done)).toEqual("download");
    expect(download.get()).toEqual({ share: null, isReady: false });
  });
});
