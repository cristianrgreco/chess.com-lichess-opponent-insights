import { isTimeToAskForRating, saveAskedForRating } from "@/postgame/rating-request.js";
import { createStorageArea } from "../chrome-storage.js";

const WIN = { isWon: true };
const LOSS = { isWon: false };
let sync;

beforeEach(() => {
  sync = createStorageArea();
  vi.stubGlobal("chrome", { ...chrome, storage: { sync } });
});

async function finish(...cards) {
  const answers = [];
  for (const card of cards) answers.push(await isTimeToAskForRating(card));
  return answers;
}

test("asks on the first win after five games", async () => {
  expect(await finish(WIN, WIN, LOSS, WIN, WIN)).toEqual([false, false, false, false, false]);
  expect(await finish(LOSS, WIN)).toEqual([false, true]);
});

test("asks again after the next win if there was no time to notice it", async () => {
  sync.items.ratingRequest = { games: 5 };

  expect(await finish(WIN, WIN)).toEqual([true, true]);
});

test("never asks again once it has been noticed, and stops counting games", async () => {
  sync.items.ratingRequest = { games: 5 };

  await saveAskedForRating();

  expect(await finish(...Array(10).fill(WIN))).toEqual(Array(10).fill(false));
  expect(sync.items).toEqual({ ratingRequest: { hasAsked: true } });
});

test("doesn't ask when Chrome's storage can't be read", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("chrome", { ...chrome, storage: undefined });

  expect(await finish(WIN)).toEqual([false]);
  await expect(saveAskedForRating()).resolves.toBeUndefined();
});
