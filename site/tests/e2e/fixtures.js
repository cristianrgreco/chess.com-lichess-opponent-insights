import { test as base, expect } from "@playwright/test";
import { encodeGame } from "../../../insights/src/handoff.js";
import { readGames, toGame } from "../../../insights/tests/support/games.js";
import { isRealEngine, replayEngine } from "./recorded-engine.js";

export { expect };

const USED_REAL_ENGINE =
  "The real engine answered instead of the recorded one: a route of this test caught /engine/. Call route.fallback() for it.";

export const test = base.extend({
  hasRealEngine: [false, { option: true }],
  context: async ({ context, hasRealEngine }, run) => {
    if (!hasRealEngine) await replayEngine(context);
    await run(context);
  },
  page: async ({ page, hasRealEngine }, run) => {
    const mistakes = [];
    page.on(
      "console",
      (message) => message.text().includes("Content Security Policy") && mistakes.push(message.text()),
    );
    page.on("pageerror", (error) => mistakes.push(error.message));
    page.on("response", (response) => {
      if (!hasRealEngine && isRealEngine(response)) mistakes.push(USED_REAL_ENGINE);
    });
    await run(page);
    expect(mistakes).toEqual([]);
  },
});

export const gameCalled = (id) => toGame(readGames().find((game) => game.id === id));

export function addressOf(game, { card = false, move = null } = {}) {
  const fromCard = card ? `&from=card${move === null ? "" : `&move=${move}`}` : "";
  return `/${game.site}/${game.id}#${encodeGame(game)}${fromCard}`;
}

export const card = (page) => page.locator(".card").first();
export const heading = (page) => card(page).getByRole("heading", { level: 2 });
export const title = (page) => page.getByRole("heading", { level: 1 });

export async function isExplained(page) {
  await expect(page.locator(".advice")).toBeVisible();
  await expect(page.getByText("Working out why")).toHaveCount(0);
}

export const afterASecond = (page) => page.waitForTimeout(1000);

export const showMoves = (page) => page.locator(".move-list__heading button").click();

export async function holdEngine(page) {
  const { promise, resolve } = Promise.withResolvers();
  await page.route("**/engine/*.js", async (route) => {
    if (route.request().resourceType() !== "fetch") await promise;
    await route.fallback();
  });
  return resolve;
}

export async function holdDownload(page) {
  const { promise, resolve } = Promise.withResolvers();
  await page.route("**/engine/*.wasm", async (route) => {
    if ((await promise) === "drop") await route.abort();
    else await route.continue();
  });
  return { drop: () => resolve("drop"), release: () => resolve("release") };
}

export function playOn(board) {
  const press = (square) => board.getByRole("button", { name: new RegExp(`^${square}\\b`) }).press("Enter");
  return async (from, to) => {
    await press(from);
    await press(to);
  };
}
