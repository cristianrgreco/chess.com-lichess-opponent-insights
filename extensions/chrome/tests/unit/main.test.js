// @vitest-environment-options { "url": "https://lichess.org/game/abcd1234" }
import { act } from "@testing-library/react";
import { vi } from "vitest";
import { createStorageArea } from "./chrome-storage.js";
import { loadPage } from "./page-fixtures.js";

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';
const askBackground = vi.fn(async () => ({}));
const panel = () => document.querySelector(".ca_panel");

async function open(modify) {
  vi.resetModules();
  document.body.replaceWith(document.importNode(loadPage("lichess-game.html", modify).body, true));
  await act(async () => {
    await import("@/main.jsx");
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("chrome", {
    ...chrome,
    runtime: { ...chrome.runtime, sendMessage: askBackground },
    storage: { sync: createStorageArea() },
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

describe("on Lichess", () => {
  test("renders above the chat", async () => {
    await open();

    expect(document.querySelector(".mchat").previousElementSibling).toContainElement(panel());
  });

  test("renders below the game info when the chat is disabled", async () => {
    await open((html) => html.replace('<section class="mchat">Chat room</section>', ""));

    expect(document.querySelector(".round__side").lastElementChild).toContainElement(panel());
  });

  test.each([
    [
      "the game is a variant",
      (html) => html.replace(GAME_SETUP, '3+2 • Rated • <a class="variant-link" href="/variant/chess960">CHESS960</a>'),
    ],
    [
      "the opponent is anonymous",
      (html) => html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a> (1843)', "Anonymous"),
    ],
    ["the page isn't a game", (html) => html.replace(/<main[\s\S]*<\/main>/, "").replace("playing", "")],
  ])("does nothing when %s", async (_, modify) => {
    await open(modify);

    expect(panel()).not.toBeInTheDocument();
    expect(askBackground).not.toHaveBeenCalled();
  });
});
