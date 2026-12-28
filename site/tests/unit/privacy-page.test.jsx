import { fireEvent, screen } from "@testing-library/react";
import { PrivacyPage } from "@/pages/PrivacyPage.jsx";
import { lasting } from "@/storage/browser-storage.js";
import { readPlayers, savePlayers } from "@/storage/saved.js";
import { blockStorage } from "./support/block-storage.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

const button = (name) => screen.getByRole("button", { name });
const press = (name) => fireEvent.click(button(name));

beforeEach(() => {
  lasting.clear();
  savePlayers({ chesscom: "somebody" });
  vi.stubGlobal("indexedDB", {
    deleteDatabase() {
      const request = {};
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  renderInEnglish(<PrivacyPage />);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("asks once more before it forgets everything", async () => {
  press("Forget everything on this device");
  expect(screen.getByRole("group", { name: /can’t be undone/ })).toBeVisible();
  expect(readPlayers()).toEqual({ chesscom: "somebody" });

  press("Forget everything");

  expect(await screen.findByText(/This browser has forgotten/)).toBeVisible();
  expect(readPlayers()).toEqual({});
});

test("forgets what a browser without storage only knew for now", async () => {
  blockStorage();
  savePlayers({ lichess: "somebody" });
  expect(readPlayers()).toEqual({ lichess: "somebody" });

  press("Forget everything on this device");
  press("Forget everything");

  expect(await screen.findByText(/This browser has forgotten/)).toBeVisible();
  expect(readPlayers()).toEqual({});
});

test("forgets nothing when cancelled, and keeps the focus where the player is", () => {
  press("Forget everything on this device");
  expect(button("Cancel")).toHaveFocus();
  button("Don’t count my visits").focus();
  press("Don’t count my visits");
  expect(button("Count my visits again")).toHaveFocus();

  press("Cancel");

  expect(button("Forget everything on this device")).toHaveFocus();
  expect(screen.queryByText(/can’t be undone/)).toBeNull();
  expect(readPlayers()).toEqual({ chesscom: "somebody" });
});
