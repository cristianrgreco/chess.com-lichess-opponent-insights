// @vitest-environment node
import { vi } from "vitest";
import { ChromeWebStore } from "../../../scripts/release/chrome-web-store.mjs";

const ITEM_URL = "https://chromewebstore.googleapis.com/v2/publishers/publisher/items/extension";
const UPLOAD_URL = "https://chromewebstore.googleapis.com/upload/v2/publishers/publisher/items/extension:upload";

function createStore(...responses) {
  const fetch = vi.fn();
  for (const [status, body] of responses) {
    fetch.mockResolvedValueOnce(new Response(body === undefined ? "" : JSON.stringify(body), { status }));
  }
  const sleep = vi.fn(async () => {});
  const store = new ChromeWebStore({
    publisherId: "publisher",
    extensionId: "extension",
    accessToken: "token",
    fetch,
    sleep,
  });
  return { store, fetch, sleep };
}

test("requires its configuration", () => {
  expect(() => new ChromeWebStore({ publisherId: "publisher", extensionId: "", accessToken: "token" })).toThrow(
    "extensionId is required",
  );
});

test("fetches the published and submitted versions", async () => {
  const { store, fetch } = createStore([
    200,
    {
      publishedItemRevisionStatus: {
        state: "PUBLISHED",
        distributionChannels: [{ deployPercentage: 100, crxVersion: "1.6.0" }],
      },
      submittedItemRevisionStatus: { state: "PENDING_REVIEW", distributionChannels: [{ crxVersion: "1.6.1" }] },
    },
  ]);

  expect(await store.fetchVersions()).toEqual(["1.6.0", "1.6.1"]);
  expect(fetch).toHaveBeenCalledWith(`${ITEM_URL}:fetchStatus`, {
    method: "GET",
    body: undefined,
    headers: { Authorization: "Bearer token" },
  });
});

test("has no versions for an item with nothing published or submitted", async () => {
  const { store } = createStore([200, {}]);

  expect(await store.fetchVersions()).toEqual([]);
});

test("uploads a zip", async () => {
  const { store, fetch } = createStore([200, { uploadState: "SUCCEEDED", crxVersion: "1.6.1" }]);
  const zip = Buffer.from("zip");

  expect(await store.upload(zip)).toEqual({ crxVersion: "1.6.1" });
  expect(fetch).toHaveBeenCalledWith(UPLOAD_URL, {
    method: "POST",
    body: zip,
    headers: { Authorization: "Bearer token", "Content-Type": "application/zip" },
  });
});

test("waits for an upload that is processed asynchronously", async () => {
  const { store, fetch, sleep } = createStore(
    [200, { uploadState: "IN_PROGRESS" }],
    [200, { lastAsyncUploadState: "IN_PROGRESS" }],
    [200, { lastAsyncUploadState: "SUCCEEDED" }],
  );

  await store.upload(Buffer.from("zip"), { pollIntervalMs: 10 });

  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[1][0]).toEqual(`${ITEM_URL}:fetchStatus`);
  expect(sleep).toHaveBeenCalledWith(10);
});

test("gives up waiting for an upload eventually", async () => {
  const { store } = createStore([200, { uploadState: "IN_PROGRESS" }], [200, { lastAsyncUploadState: "IN_PROGRESS" }]);

  await expect(store.upload(Buffer.from("zip"), { maxPolls: 1 })).rejects.toThrow("Timed out");
});

test("fails when the upload fails", async () => {
  const { store } = createStore([200, { uploadState: "FAILED" }]);

  await expect(store.upload(Buffer.from("zip"))).rejects.toThrow("upload failed with state FAILED");
});

test("fails with the response body when a request is rejected", async () => {
  const { store } = createStore([400, { error: { message: "Version must be greater than 1.6.1" } }]);

  await expect(store.upload(Buffer.from("zip"))).rejects.toThrow(/status 400: .*Version must be greater than 1.6.1/);
});

test("publishes", async () => {
  const { store, fetch } = createStore([200, { state: "PENDING_REVIEW" }]);

  expect(await store.publish()).toEqual({ state: "PENDING_REVIEW" });
  const [url, { method, body }] = fetch.mock.lastCall;
  expect(url).toEqual(`${ITEM_URL}:publish`);
  expect(method).toEqual("POST");
  expect(JSON.parse(body)).toEqual({ publishType: "DEFAULT_PUBLISH" });
});

test("fails when publishing is rejected", async () => {
  const { store } = createStore([200, { state: "REJECTED" }]);

  await expect(store.publish()).rejects.toThrow("publish failed with state REJECTED");
});

test("fetches the version in review", async () => {
  const { store } = createStore([
    200,
    {
      publishedItemRevisionStatus: { state: "PUBLISHED", distributionChannels: [{ crxVersion: "1.6.2" }] },
      submittedItemRevisionStatus: { state: "PENDING_REVIEW", distributionChannels: [{ crxVersion: "1.6.3" }] },
    },
  ]);

  expect(await store.fetchVersionInReview()).toEqual("1.6.3");
});

test.each([
  ["nothing is submitted", { publishedItemRevisionStatus: { state: "PUBLISHED" } }],
  ["the submission was rejected", { submittedItemRevisionStatus: { state: "REJECTED" } }],
  ["the submission was cancelled", { submittedItemRevisionStatus: { state: "CANCELLED" } }],
])("has no version in review when %s", async (_, status) => {
  const { store } = createStore([200, status]);

  expect(await store.fetchVersionInReview()).toBeUndefined();
});
