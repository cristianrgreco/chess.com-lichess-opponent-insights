import { act } from "@testing-library/react";
import { vi } from "vitest";
import { renderPanel } from "@/shared/render-panel.jsx";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";

async function render() {
  const container = document.createElement("div");
  await act(async () => {
    const rendered = renderPanel(container, <p>Panel</p>);
    await vi.runAllTimersAsync();
    await rendered;
  });
  return container.textContent;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => vi.useRealTimers());

test("shows no panel in a game that starts after the extension was turned off or removed", async () => {
  expect(await render()).toEqual("Panel");

  vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));

  expect(await render()).toEqual("");
});
