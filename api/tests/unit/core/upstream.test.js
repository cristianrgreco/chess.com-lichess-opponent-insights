import nock from "nock";
import { fetchFromUpstream, UpstreamError } from "@/core/upstream.js";

test("should return successful responses", async () => {
  nock("https://example.com").get("/ok").reply(200, { ok: true });

  const response = await fetchFromUpstream("lichess", "https://example.com/ok");

  expect(await response.json()).toEqual({ ok: true });
});

test("should throw an upstream error with the platform and status for unsuccessful responses", async () => {
  nock("https://example.com").get("/missing").reply(404, "Not found");

  const error = await fetchFromUpstream("chesscom", "https://example.com/missing").catch((err) => err);

  expect(error).toBeInstanceOf(UpstreamError);
  expect(error).toMatchObject({ platform: "chesscom", status: 404 });
});

test("should not log query parameters or headers", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  nock("https://example.com").get("/private").query(true).reply(401, "Unauthorised");

  await fetchFromUpstream("lichess", "https://example.com/private?secret=1", {
    headers: { Authorization: "Bearer secret-token" },
  }).catch(() => {});

  const logged = log.mock.calls.flat().join(" ");
  expect(logged).toContain("https://example.com/private");
  expect(logged).not.toContain("secret");
  log.mockRestore();
});

test("should propagate network errors", async () => {
  nock("https://example.com").get("/down").replyWithError("connection refused");

  await expect(fetchFromUpstream("lichess", "https://example.com/down")).rejects.toThrow();
});
