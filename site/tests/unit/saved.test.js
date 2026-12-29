import { saveAnalysis, updateList } from "@/storage/saved.js";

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

test("reads and saves a list in one transaction, so that no other tab, nor forgetting it, comes in between", async () => {
  const answer = (result) => {
    const request = { result };
    queueMicrotask(() => request.onsuccess());
    return request;
  };
  const store = { get: vi.fn(() => answer({ next: 3 })), put: vi.fn(() => answer()) };
  const transaction = vi.fn(() => ({ objectStore: () => store }));
  const open = vi.fn(() => answer({ close: vi.fn(), transaction }));
  vi.stubGlobal("indexedDB", { open });

  const saving = updateList("lichess", "Somebody", (saved) => ({ next: saved.next - 1 }));
  expect(open).toHaveBeenCalledOnce();
  await saving;

  expect(transaction.mock.calls).toEqual([["analyses", "readwrite"]]);
  expect(store.put).toHaveBeenCalledExactlyOnceWith({ next: 2 }, store.get.mock.lastCall[0]);
});
