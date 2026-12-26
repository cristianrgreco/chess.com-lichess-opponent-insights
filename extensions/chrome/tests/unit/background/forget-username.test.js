import { vi } from "vitest";
import { forgetSavedUsername } from "@/background/forget-username.js";

test("removes the username that older versions saved, once the extension updates", () => {
  const onInstalled = { addListener: vi.fn() };
  const remove = vi.fn();
  vi.stubGlobal("chrome", { ...chrome, runtime: { onInstalled }, storage: { local: { remove } } });

  forgetSavedUsername();
  expect(remove).not.toHaveBeenCalled();

  onInstalled.addListener.mock.calls[0][0]({ reason: "update" });
  expect(remove).toHaveBeenCalledExactlyOnceWith("chesscomUsername");
});
