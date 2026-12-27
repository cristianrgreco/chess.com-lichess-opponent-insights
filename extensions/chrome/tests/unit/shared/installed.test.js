import { vi } from "vitest";
import { isInstalled, whenRemoved } from "@/shared/installed.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";

const LONG_ENOUGH_MS = 5_000;
const found = async () => new Response("logo");
const missing = async () => {
  throw new TypeError("Failed to fetch");
};
const leave = vi.fn();

async function check() {
  const answer = isInstalled();
  await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
  return answer;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(missing));
  whenRemoved(leave);
});

afterEach(() => vi.useRealTimers());

test("doesn't ask for the logo while Chrome is there", async () => {
  expect(await check()).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});

describe("on a page that has lost Chrome", () => {
  beforeEach(() => vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE));

  test.each([
    ["was updated", (logo) => logo.mockImplementation(found)],
    ["is being updated right now", (logo) => logo.mockImplementationOnce(missing).mockImplementation(found)],
  ])("carries on when the extension %s", async (_, answer) => {
    answer(fetch);

    expect(await check()).toBe(true);
    expect(leave).not.toHaveBeenCalled();
  });

  test("leaves when the extension was turned off or removed", async () => {
    expect(await check()).toBe(false);
    expect(leave).toHaveBeenCalledOnce();
  });

  test("leaves as soon as the player comes back to the page", async () => {
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(leave).toHaveBeenCalledOnce();
  });
});
