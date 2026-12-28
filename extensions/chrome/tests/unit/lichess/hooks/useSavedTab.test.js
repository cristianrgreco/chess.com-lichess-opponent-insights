import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import useSavedTab, { readSavedTab } from "@/lichess/hooks/useSavedTab.js";
import { createStorageArea } from "../../chrome-storage.js";

const openPage = async () => {
  const savedTab = await readSavedTab();
  return renderHook(() => useSavedTab(savedTab)).result;
};
const saveIn = (sync) => vi.stubGlobal("chrome", { ...chrome, storage: { sync } });

test("reads and writes the tab in the format of earlier versions", async () => {
  const storage = createStorageArea({ preferences: '{"currentTab":"CLOCK"}' });
  saveIn(storage);
  const page = await openPage();
  expect(page.current[0]).toEqual("CLOCK");

  act(() => page.current[1]("ENDINGS"));

  expect(page.current[0]).toEqual("ENDINGS");
  expect(storage.items).toEqual({ preferences: '{"currentTab":"ENDINGS"}' });
  expect((await openPage()).current[0]).toEqual("ENDINGS");
});

test("changes tab when the browser's storage isn't available", async () => {
  saveIn(undefined);
  const page = await openPage();
  expect(page.current[0]).toBeNull();

  act(() => page.current[1]("ENDINGS"));

  expect(page.current[0]).toEqual("ENDINGS");
});
