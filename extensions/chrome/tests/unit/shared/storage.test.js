import { vi } from "vitest";
import { forget, readStored, store } from "@/shared/storage.js";
import { createStorageArea } from "../chrome-storage.js";

test("reads what was stored, in the same area", async () => {
  const storage = { local: createStorageArea(), sync: createStorageArea() };
  vi.stubGlobal("chrome", { storage });

  await store("local", "panel", false);

  expect(storage.local.items).toEqual({ panel: false });
  expect(await readStored("local", "panel", true)).toBe(false);
  expect(await readStored("sync", "panel", true)).toBe(true);

  await forget("local", "panel");

  expect(storage.local.items).toEqual({});
});

test.each([
  ["has gone", undefined],
  [
    "fails",
    {
      sync: {
        get: () => Promise.reject(new Error("Failed")),
        set: () => Promise.reject(new Error("Failed")),
        remove: () => Promise.reject(new Error("Failed")),
      },
    },
  ],
])("fails quietly when the browser's storage %s", async (_, storage) => {
  vi.stubGlobal("chrome", { storage });

  await expect(store("sync", "tab", "CLOCK")).resolves.toBeUndefined();
  await expect(forget("sync", "tab")).resolves.toBeUndefined();
  expect(await readStored("sync", "tab", "RESULTS")).toEqual("RESULTS");
});
