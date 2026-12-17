import { vi } from "vitest";
import { fetchAnalytics as fetchChesscomAnalytics } from "@/analytics/chesscom/fetch-analytics.js";
import { fetchAnalytics as fetchLichessAnalytics } from "@/analytics/lichess/fetch-analytics.js";
import { fetchUserAnalytics } from "@/shared/api.js";

vi.mock("@/analytics/chesscom/fetch-analytics.js", () => ({
  fetchAnalytics: vi.fn(async () => ({ site: "chesscom" })),
}));
vi.mock("@/analytics/lichess/fetch-analytics.js", () => ({ fetchAnalytics: vi.fn(async () => ({ site: "lichess" })) }));

test("looks up the opponent's analytics on their site", async () => {
  expect(await fetchUserAnalytics("chesscom", "opponent", "white", "blitz")).toEqual({ site: "chesscom" });
  expect(fetchChesscomAnalytics).toHaveBeenCalledWith("opponent", "blitz", "white", expect.any(AbortSignal));

  expect(await fetchUserAnalytics("lichess", "opponent", "black", "rapid")).toEqual({ site: "lichess" });
  expect(fetchLichessAnalytics).toHaveBeenCalledWith("opponent", "rapid", "black", expect.any(AbortSignal));
});

test("stops looking when the caller aborts", async () => {
  const controller = new AbortController();
  await fetchUserAnalytics("chesscom", "opponent", "white", "blitz", controller.signal);
  const signal = fetchChesscomAnalytics.mock.lastCall[3];

  controller.abort();

  expect(signal.aborted).toBe(true);
});

test.each(["Coach Levy", "Ẩn danh 2", "name&admin=true", ""])(
  "doesn't look up %j, which isn't a username",
  async (name) => {
    await expect(fetchUserAnalytics("chesscom", name, "white", "blitz")).rejects.toThrow("isn't a chesscom username");
    expect(fetchChesscomAnalytics).not.toHaveBeenCalled();
  },
);
