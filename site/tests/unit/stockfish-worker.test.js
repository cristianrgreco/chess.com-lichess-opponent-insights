import "@/engine/stockfish-worker.js";

afterEach(() => vi.unstubAllGlobals());

test("gives Stockfish the file that the page has, and passes on what goes wrong", async () => {
  const { fetch } = self;
  const importScripts = vi.fn();
  const reportError = vi.fn();
  vi.stubGlobal("importScripts", importScripts);
  vi.stubGlobal("reportError", reportError);

  self.dispatchEvent(new MessageEvent("message", { data: { script: "/stockfish.js", wasm: "the file" } }));
  self.dispatchEvent(new MessageEvent("message", { data: "uci" }));
  self.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: "too old" }));

  expect(importScripts.mock.calls).toEqual([["/stockfish.js"]]);
  expect(await (await self.fetch("/stockfish.wasm")).text()).toEqual("the file");
  expect(reportError).toHaveBeenCalledWith("too old");
  self.fetch = fetch;
});
