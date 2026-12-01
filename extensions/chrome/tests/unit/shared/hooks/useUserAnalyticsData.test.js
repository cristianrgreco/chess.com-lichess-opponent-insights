import { renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { api, useUserAnalyticsData } from "@/shared";
import { ApiError } from "@/shared/api.js";

vi.mock("@/shared/api", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchUserAnalytics: vi.fn(),
}));

const gameInfo = { user: "user", opponent: "opponent", opponentColour: "white", gameType: "blitz" };

test("doesn't fetch Lichess analytics without an access token", () => {
  renderHook(() => useUserAnalyticsData({ platform: "lichess", gameInfo, setError: vi.fn() }));

  expect(api.fetchUserAnalytics).not.toHaveBeenCalled();
});

test("returns the analytics", async () => {
  api.fetchUserAnalytics.mockResolvedValue({ performance: {} });

  const { result } = renderHook(() => useUserAnalyticsData({ platform: "chesscom", gameInfo, setError: vi.fn() }));

  await waitFor(() => expect(result.current).toEqual({ performance: {} }));
  expect(api.fetchUserAnalytics).toHaveBeenCalledWith(
    "chesscom",
    "opponent",
    "white",
    "blitz",
    undefined,
    expect.any(AbortSignal),
  );
});

test("reports an error when the analytics can't be fetched", async () => {
  api.fetchUserAnalytics.mockRejectedValue(new ApiError(502));
  const setError = vi.fn();

  renderHook(() => useUserAnalyticsData({ platform: "chesscom", gameInfo, setError }));

  await waitFor(() => expect(setError).toHaveBeenCalledWith("Failed to fetch user analytics."));
});

test("calls onUnauthorised instead of reporting an error when the access token is rejected", async () => {
  api.fetchUserAnalytics.mockRejectedValue(new ApiError(401));
  const setError = vi.fn();
  const onUnauthorised = vi.fn();

  renderHook(() =>
    useUserAnalyticsData({ platform: "lichess", gameInfo, accessToken: "token", setError, onUnauthorised }),
  );

  await waitFor(() => expect(onUnauthorised).toHaveBeenCalled());
  expect(setError).not.toHaveBeenCalled();
});

test("doesn't report an error for a request aborted by unmounting", async () => {
  api.fetchUserAnalytics.mockImplementation(
    (platform, opponent, colour, gameType, accessToken, signal) =>
      new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(new DOMException("Aborted")))),
  );
  const setError = vi.fn();

  const { unmount } = renderHook(() => useUserAnalyticsData({ platform: "chesscom", gameInfo, setError }));
  unmount();
  await new Promise((resolve) => setTimeout(resolve));

  expect(setError).not.toHaveBeenCalled();
});
