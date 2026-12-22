import { saveRatingRequestClosed, shouldAskForRating } from "@/postgame/rating-request.js";
import { createStorageArea } from "../chrome-storage.js";

let sync;

beforeEach(() => {
  sync = createStorageArea();
  vi.stubGlobal("chrome", { ...chrome, storage: { sync } });
});

async function finishGames(count) {
  const answers = [];
  for (let game = 0; game < count; game++) answers.push(await shouldAskForRating());
  return answers;
}

test("asks after five games, and keeps asking until it's closed", async () => {
  expect(await finishGames(5)).toEqual(Array(5).fill(false));
  expect(await finishGames(3)).toEqual(Array(3).fill(true));

  await saveRatingRequestClosed();

  expect(await finishGames(10)).toEqual(Array(10).fill(false));
  expect(sync.items).toEqual({ ratingRequest: { isClosed: true } });
});

test("doesn't ask when Chrome's storage can't be read", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("chrome", { ...chrome, storage: undefined });

  expect(await shouldAskForRating()).toBe(false);
  await expect(saveRatingRequestClosed()).resolves.toBeUndefined();
});

test("stays closed when Chrome's storage can't be read once", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  await saveRatingRequestClosed();
  vi.spyOn(sync, "get").mockRejectedValueOnce(new Error("Couldn't read"));

  expect(await finishGames(10)).toEqual(Array(10).fill(false));
  expect(sync.items).toEqual({ ratingRequest: { isClosed: true } });
});
