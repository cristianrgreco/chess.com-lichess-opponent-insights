import { vi } from "vitest";
import { forgetSavedUsername } from "@/background/forget-username.js";

test("removes the username that older versions saved", () => {
  const remove = vi.fn();
  vi.stubGlobal("chrome", { ...chrome, storage: { local: { remove } } });

  forgetSavedUsername();

  expect(remove).toHaveBeenCalledExactlyOnceWith("chesscomUsername");
});
