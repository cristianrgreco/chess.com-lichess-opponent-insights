import { cleanup, fireEvent, screen } from "@testing-library/react";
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

  expect(await screen.findByText(/This browser has forgotten/)).toHaveFocus();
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

const sendGlobalPrivacyControl = () => vi.stubGlobal("navigator", { ...navigator, globalPrivacyControl: true });

async function openInNewTab() {
  cleanup();
  vi.resetModules();
  const [usage, privacy, english] = await Promise.all([
    import("@/usage/usage.js"),
    import("@/pages/PrivacyPage.jsx"),
    import("./support/render-in-english.jsx"),
  ]);
  usage.startCounting();
  const open = () => english.renderInEnglish(<privacy.PrivacyPage />);
  open();
  return () => {
    cleanup();
    open();
  };
}

test.each([
  ["saves nothing", blockStorage, /isn’t counted, because it doesn’t save anything/],
  ["sends Global Privacy Control", sendGlobalPrivacyControl, /isn’t counted, because it asks websites not to sell/],
])("says why a browser that %s isn't counted, without a button that changes nothing", async (_, prepare, reason) => {
  prepare();
  const comeBack = await openInNewTab();
  expect(screen.getByText(reason)).toBeVisible();
  expect(screen.queryByRole("button", { name: /my visits/ })).toBeNull();

  press("Forget everything on this device");
  press("Forget everything");
  await screen.findByText(/This browser has forgotten/);
  comeBack();
  expect(screen.getByText(reason)).toBeVisible();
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

test("forgets what this tab kept when everything is forgotten in another one", () => {
  sessionStorage.setItem("left", "{}");

  window.dispatchEvent(new StorageEvent("storage", { key: "boards" }));
  expect(sessionStorage).toHaveLength(1);
  window.dispatchEvent(new StorageEvent("storage", { key: null }));

  expect(sessionStorage).toHaveLength(0);
});
