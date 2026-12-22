import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import useSavedTab from "@/lichess/hooks/useSavedTab.js";
import { createStorageArea } from "../../chrome-storage.js";

const openPage = async () => (await act(async () => renderHook(useSavedTab))).result;
const saveIn = (sync) => vi.stubGlobal("chrome", { ...chrome, storage: { sync } });

test("reads and writes the tab in the format of earlier versions", async () => {
  const storage = createStorageArea({ preferences: '{"currentTab":"CLOCK"}' });
  saveIn(storage);
  const page = await openPage();
  expect(page.current[0]).toEqual("CLOCK");

  act(() => page.current[1]("ENDINGS"));

  expect(page.current[0]).toEqual("ENDINGS");
  expect(storage.items).toEqual({ preferences: '{"currentTab":"ENDINGS"}' });
});

test("keeps a tab chosen before the saved one is known", async () => {
  const saved = Promise.withResolvers();
  saveIn({ ...createStorageArea(), get: () => saved.promise });
  const page = await openPage();

  act(() => page.current[1]("ENDINGS"));
  await act(async () => saved.resolve({ preferences: '{"currentTab":"CLOCK"}' }));

  expect(page.current[0]).toEqual("ENDINGS");
});

test("changes tab when the browser's storage isn't available", async () => {
  saveIn(undefined);
  const page = await openPage();
  expect(page.current[0]).toBeNull();

  act(() => page.current[1]("ENDINGS"));

  expect(page.current[0]).toEqual("ENDINGS");
});
