import { existsSync } from "node:fs";
import path from "node:path";
import { SCRIPT, WASM } from "@/engine/stockfish-address.js";

let files;
const answerWith = (answer) => vi.stubGlobal("fetch", vi.fn(answer));
const asked = () => fetch.mock.calls.map(([address]) => address);

beforeEach(async () => {
  vi.resetModules();
  files = await import("@/engine/stockfish-files.js");
});
afterEach(() => vi.unstubAllGlobals());

test.each([SCRIPT, WASM])("%s is among the website's files", (address) => {
  expect(existsSync(path.join(import.meta.dirname, "../../public", address))).toBe(true);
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
  await expect(files.downloadStockfish()).rejects.toThrow(message);

  answerWith(async (address) => new Response(address));
  const wasm = await files.downloadStockfish();

  expect(await wasm.text()).toEqual(WASM);
});
