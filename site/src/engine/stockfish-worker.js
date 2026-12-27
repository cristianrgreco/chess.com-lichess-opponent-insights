self.addEventListener("unhandledrejection", ({ reason }) => self.reportError(reason));

self.addEventListener(
  "message",
  ({ data: wasm }) => {
    self.fetch = async () => new Response(wasm);
    self.importScripts(STOCKFISH_SCRIPT);
  },
  { once: true },
);
