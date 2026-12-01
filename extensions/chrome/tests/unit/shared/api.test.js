import { vi } from "vitest";
import { ApiError, fetchOpponentNotes, fetchUserAnalytics, saveOpponentNotes } from "@/shared/api.js";

const API = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ ok: true }))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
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

test("fetches opponent notes with URL-encoded parameters", async () => {
  await fetchOpponentNotes("my user", "opp/onent");

  expect(fetch.mock.lastCall[0]).toEqual(`${API}/opponent-notes?username=my+user&opponentName=opp%2Fonent`);
});

test("saves opponent notes", async () => {
  await saveOpponentNotes("user", "opponent", "notes");

  expect(fetch.mock.lastCall[0]).toEqual(`${API}/opponent-notes`);
  expect(fetch.mock.lastCall[1]).toMatchObject({ method: "POST" });
  expect(JSON.parse(fetch.mock.lastCall[1].body)).toEqual({
    username: "user",
    opponentName: "opponent",
    notes: "notes",
  });
});

test("rejects when saving notes fails", async () => {
  fetch.mockResolvedValue(new Response("", { status: 500 }));

  await expect(saveOpponentNotes("user", "opponent", "notes")).rejects.toMatchObject({ status: 500 });
});
