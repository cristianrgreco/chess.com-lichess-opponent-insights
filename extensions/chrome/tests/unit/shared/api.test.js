import { vi } from "vitest";
import { ApiError, fetchUserAnalytics } from "@/shared/api.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";

const API = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ ok: true }))),
  );
});

test("fetches user analytics with URL-encoded parameters", async () => {
  await fetchUserAnalytics("chesscom", "name&admin=true", "white", "blitz");

  const [url, options] = fetch.mock.lastCall;
  expect(url).toEqual(
    `${API}/user-analytics?platform=chesscom&username=name%26admin%3Dtrue&gameType=blitz&colour=white`,
  );
  expect(options.headers).toBeUndefined();
});

test("sends the access token when there is one", async () => {
  await fetchUserAnalytics("lichess", "opponent", "black", "rapid", "token");

  expect(fetch.mock.lastCall[1].headers).toEqual({ Authorization: "Bearer token" });
});

test("rejects with the response status when a request fails", async () => {
  fetch.mockResolvedValue(new Response("", { status: 401 }));

  const error = await fetchUserAnalytics("lichess", "opponent", "black", "rapid", "token").catch((err) => err);

  expect(error).toBeInstanceOf(ApiError);
  expect(error.status).toEqual(401);
});

test("sends nothing about the opponent once the extension was turned off or removed", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);
  fetch.mockRejectedValue(new TypeError("Failed to fetch"));

  const lookup = expect(fetchUserAnalytics("chesscom", "opponent", "white", "blitz")).rejects.toThrow();
  await vi.runAllTimersAsync();
  await lookup;

  expect(fetch.mock.calls.filter(([url]) => url.startsWith(API))).toEqual([]);
  vi.useRealTimers();
});
