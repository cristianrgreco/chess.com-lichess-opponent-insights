self.addEventListener("unhandledrejection", ({ reason }) => self.reportError(reason));

self.addEventListener(
  "message",
  ({ data: { script, wasm } }) => {
    self.fetch = async () => new Response(wasm);
    self.importScripts(script);
  },
  { once: true },
);
