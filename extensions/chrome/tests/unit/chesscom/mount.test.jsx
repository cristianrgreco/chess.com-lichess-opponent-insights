// @vitest-environment-options { "url": "https://www.chess.com/play/online" }
import { act } from "@testing-library/react";
import { vi } from "vitest";
import "@/chesscom/page-board.iife.js";
import { mountOnChesscom } from "@/chesscom/mount.jsx";
import * as api from "@/shared/api.js";
import { createAnalytics } from "../../analytics.js";
import { setBoard } from "../../e2e/chesscom-board.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";
import { createStorageArea } from "../chrome-storage.js";

vi.mock("@/shared/api", () => ({ fetchUserAnalytics: vi.fn() }));

const panel = () => document.querySelector(".ca_chesscom");

async function startGame() {
  window.history.pushState(null, "", "/game/live/123");
  await act(async () => {
    setBoard();
    navigation.dispatchEvent(new Event("currententrychange"));
  });
}

test("keeps the panel closed in a game that starts after an update, if it was closed before", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", async () => new Response());
  vi.stubGlobal("chrome", {
    ...chrome,
    runtime: { ...chrome.runtime, id: "extension" },
    storage: { local: createStorageArea({ chesscomPanelOpen: false }) },
  });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());

  mountOnChesscom();
  await act(async () => {});
  expect(panel()).not.toBeInTheDocument();
  vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);
  await startGame();

  await vi.waitFor(() => expect(panel()).toHaveTextContent("Last 60 blitz games as White"));
  expect(panel().dataset.open).toEqual("false");
});
