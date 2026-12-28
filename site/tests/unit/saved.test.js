import { saveAnalysis } from "@/storage/saved.js";

afterEach(() => vi.unstubAllGlobals());

test("closes the storage after a failed write, so that everything can still be forgotten", async () => {
  const close = vi.fn();
  const put = () => {
    throw new DOMException("No room", "QuotaExceededError");
  };
  const open = () => {
    const request = { result: { close, transaction: () => ({ objectStore: () => ({ put }) }) } };
    queueMicrotask(() => request.onsuccess());
    return request;
  };
  vi.stubGlobal("indexedDB", { open });

  await saveAnalysis({ site: "lichess", id: "abcd1234", side: "white", moves: [] }, { phase: "complete" });

  expect(close).toHaveBeenCalledOnce();
});
