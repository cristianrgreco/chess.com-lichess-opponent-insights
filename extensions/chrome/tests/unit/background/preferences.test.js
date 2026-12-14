// @vitest-environment node
import { vi } from "vitest";

const storage = new Map();
const onConnectListeners = [];

vi.stubGlobal("chrome", {
  runtime: { onConnect: { addListener: (listener) => onConnectListeners.push(listener) } },
  storage: {
    sync: {
      get: async (key) => (storage.has(key) ? { [key]: storage.get(key) } : {}),
      set: async (items) => Object.entries(items).forEach(([key, value]) => storage.set(key, value)),
    },
  },
});

await import("@/background/preferences.js");

function connectPort() {
  const port = { postMessage: vi.fn(), onMessage: { addListener: vi.fn() } };
  onConnectListeners.forEach((listener) => listener(port));
  const send = (message) => port.onMessage.addListener.mock.calls.forEach(([listener]) => listener(message));
  return { port, send };
}

beforeEach(() => storage.clear());

test("returns nothing when no preferences are saved", async () => {
  const { port, send } = connectPort();

  send({ action: "GET_PREFERENCES" });

  await vi.waitFor(() =>
    expect(port.postMessage).toHaveBeenCalledWith({ action: "GET_PREFERENCES", payload: undefined }),
  );
});

test("returns saved preferences on the next page", async () => {
  connectPort().send({ action: "SAVE_PREFERENCES", payload: { currentTab: "CLOCK" } });
  await vi.waitFor(() => expect(storage.size).toEqual(1));

  const { port, send } = connectPort();
  send({ action: "GET_PREFERENCES" });

  await vi.waitFor(() =>
    expect(port.postMessage).toHaveBeenCalledWith({ action: "GET_PREFERENCES", payload: { currentTab: "CLOCK" } }),
  );
});
