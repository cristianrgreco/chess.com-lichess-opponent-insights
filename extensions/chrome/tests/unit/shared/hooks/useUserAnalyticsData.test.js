import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import * as api from "@/shared/api.js";
import useUserAnalyticsData from "@/shared/hooks/useUserAnalyticsData.js";
import { ApiError } from "@/shared/api.js";

vi.mock("@/shared/api", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchUserAnalytics: vi.fn(),
}));

const gameInfo = { user: "user", opponent: "opponent", opponentColour: "white", gameType: "blitz" };
const analytics = { performance: {} };

test("doesn't fetch Lichess analytics without an access token", () => {
  const { result } = renderHook(() => useUserAnalyticsData({ platform: "lichess", gameInfo }));

  expect(api.fetchUserAnalytics).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ userAnalytics: null, failed: false });
});

test("returns the analytics", async () => {
  api.fetchUserAnalytics.mockResolvedValue(analytics);

  const { result } = renderHook(() => useUserAnalyticsData({ platform: "chesscom", gameInfo }));

  await waitFor(() => expect(result.current).toMatchObject({ userAnalytics: analytics, failed: false }));
  expect(api.fetchUserAnalytics).toHaveBeenCalledWith(
    "chesscom",
    "opponent",
    "white",
    "blitz",
    undefined,
    expect.any(AbortSignal),
  );
});

test("fails when the analytics can't be fetched, and can try again", async () => {
  api.fetchUserAnalytics.mockRejectedValueOnce(new ApiError(502)).mockResolvedValueOnce(analytics);

  const { result } = renderHook(() => useUserAnalyticsData({ platform: "chesscom", gameInfo }));
  await waitFor(() => expect(result.current).toMatchObject({ userAnalytics: null, failed: true }));

  act(() => result.current.retry());
  expect(result.current.failed).toEqual(false);
  await waitFor(() => expect(result.current).toMatchObject({ userAnalytics: analytics, failed: false }));
});

test("calls onUnauthorised instead of failing when the access token is rejected", async () => {
  api.fetchUserAnalytics.mockRejectedValue(new ApiError(401));
  const onUnauthorised = vi.fn();

  const { result } = renderHook(() =>
    useUserAnalyticsData({ platform: "lichess", gameInfo, accessToken: "token", onUnauthorised }),
  );

  await waitFor(() => expect(onUnauthorised).toHaveBeenCalled());
  expect(result.current.failed).toEqual(false);
});

test("drops the analytics of the previous opponent", async () => {
  api.fetchUserAnalytics.mockResolvedValueOnce(analytics).mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook((props) => useUserAnalyticsData({ platform: "chesscom", ...props }), {
    initialProps: { gameInfo },
  });
  await waitFor(() => expect(result.current.userAnalytics).toEqual(analytics));

  rerender({ gameInfo: { ...gameInfo, opponent: "another" } });

  expect(result.current.userAnalytics).toBeNull();
});

test("doesn't fail for a request aborted by unmounting", async () => {
  api.fetchUserAnalytics.mockImplementation(
    (platform, opponent, colour, gameType, accessToken, signal) =>
      new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(new DOMException("Aborted")))),
  );

  const { result, unmount } = renderHook(() => useUserAnalyticsData({ platform: "chesscom", gameInfo }));
  unmount();
  await new Promise((resolve) => setTimeout(resolve));

  expect(result.current.failed).toEqual(false);
});
