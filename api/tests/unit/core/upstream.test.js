import nock from "nock";
import { fetchFromUpstream, isTimeout, timeouts, UpstreamError, withDeadline } from "@/core/upstream.js";

test("should return successful responses", async () => {
  nock("https://example.com").get("/ok").reply(200, { ok: true });

  const response = await fetchFromUpstream("lichess", "https://example.com/ok");

  expect(await response.json()).toEqual({ ok: true });
});

test("should say which app is asking, and keep the other headers", async () => {
  nock("https://example.com", {
    reqheaders: { "user-agent": /chessgameinsights\.com/, authorization: "Bearer token" },
  })
    .get("/ok")
    .reply(200);

  const response = await fetchFromUpstream("lichess", "https://example.com/ok", {
    headers: { Authorization: "Bearer token" },
  });

  expect(response.status).toBe(200);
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

test.each([200, 404])("should log how long a %i took to arrive", async (status) => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(
    () => new Promise((resolve) => setTimeout(resolve, 50, new Response("{}", { status }))),
  );

  await fetchFromUpstream("chesscom", "https://example.com/timed").catch(() => {});

  const [, ms] = log.mock.calls[0][0].match(
    new RegExp(`^chesscom https://example.com/timed answered ${status} in (\\d+) ms$`),
  );
  expect(Number(ms)).toBeGreaterThanOrEqual(45);
  expect(Number(ms)).toBeLessThan(1_000);
});

test("should propagate network errors", async () => {
  nock("https://example.com").get("/down").replyWithError("connection refused");

  await expect(fetchFromUpstream("lichess", "https://example.com/down")).rejects.toThrow();
});

function stalledFetch() {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(
      (url, { signal }) =>
        new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    );
}

describe("timeouts", () => {
  const defaults = { ...timeouts };

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    Object.assign(timeouts, defaults);
  });

  test("should throw a 504 upstream error when a request takes too long", async () => {
    timeouts.requestMs = 20;
    stalledFetch();

    const error = await fetchFromUpstream("chesscom", "https://example.com/slow").catch((err) => err);

    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ platform: "chesscom", status: 504 });
    expect(isTimeout(error)).toBe(true);
    expect(console.log).toHaveBeenCalledWith(
      expect.stringMatching(/^chesscom https:\/\/example\.com\/slow timed out after \d+ ms$/),
    );
  });

  test("should abort the request, including reading its body, when it takes too long", async () => {
    timeouts.requestMs = 20;
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));

    await fetchFromUpstream("chesscom", "https://example.com/ok");
    const { signal } = fetch.mock.lastCall[1];
    await vi.waitFor(() => expect(signal.aborted).toBe(true));

    expect(isTimeout(signal.reason)).toBe(true);
  });

  test("should wait longer for a request given its own timeout", async () => {
    timeouts.requestMs = 1;
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_, { signal }) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve(new Response("{}")), 20);
          signal.addEventListener("abort", () => (clearTimeout(timer), reject(signal.reason)));
        }),
    );

    const response = await fetchFromUpstream("lichess", "https://example.com/slow", { timeoutMs: 1_000 });

    expect(response.ok).toBe(true);
    expect(globalThis.fetch.mock.lastCall[1]).not.toHaveProperty("timeoutMs");
  });

  test("should give up on requests still in progress when the deadline passes", async () => {
    timeouts.deadlineMs = 20;
    stalledFetch();

    const error = await withDeadline(() => fetchFromUpstream("lichess", "https://example.com/slow")).catch(
      (err) => err,
    );

    expect(error).toMatchObject({ platform: "lichess", status: 504 });
  });

  test("should not apply a deadline outside withDeadline", async () => {
    timeouts.deadlineMs = 1;
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));

    await fetchFromUpstream("chesscom", "https://example.com/ok");
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(fetch.mock.lastCall[1].signal.aborted).toBe(false);
  });

  test("should pass on other errors", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));

    await expect(fetchFromUpstream("chesscom", "https://example.com/down")).rejects.toThrow("fetch failed");
  });
});
