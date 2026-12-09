/*
 * Minimal Chrome Web Store API (v2) client.
 *
 * @see https://developer.chrome.com/docs/webstore/using-api
 * @see https://developer.chrome.com/docs/webstore/api/reference/rest
 */

const BASE_URL = "https://chromewebstore.googleapis.com";

export class ChromeWebStore {
  constructor({ publisherId, extensionId, accessToken, fetch = globalThis.fetch, sleep = defaultSleep }) {
    for (const [name, value] of Object.entries({ publisherId, extensionId, accessToken })) {
      if (!value) {
        throw new Error(`Chrome Web Store ${name} is required`);
      }
    }
    this.itemPath = `publishers/${publisherId}/items/${extensionId}`;
    this.accessToken = accessToken;
    this.fetch = fetch;
    this.sleep = sleep;
  }

  async fetchStatus() {
    return this.#request("GET", `${BASE_URL}/v2/${this.itemPath}:fetchStatus`);
  }

  /**
   * Versions the store already has: published, and submitted for review. A new upload must be greater than these.
   */
  async fetchVersions() {
    const status = await this.fetchStatus();
    return [status.publishedItemRevisionStatus, status.submittedItemRevisionStatus]
      .flatMap((revision) => revision?.distributionChannels ?? [])
      .map((channel) => channel.crxVersion)
      .filter(Boolean);
  }

  async fetchVersionInReview() {
    const { submittedItemRevisionStatus: submitted } = await this.fetchStatus();
    if (submitted?.state !== "PENDING_REVIEW") {
      return undefined;
    }
    return submitted.distributionChannels?.find((channel) => channel.crxVersion)?.crxVersion ?? "unknown";
  }

  async upload(zip, { pollIntervalMs = 5000, maxPolls = 60 } = {}) {
    let { uploadState, crxVersion } = await this.#request("POST", `${BASE_URL}/upload/v2/${this.itemPath}:upload`, {
      body: zip,
      headers: { "Content-Type": "application/zip" },
    });

    for (let polls = 0; uploadState === "IN_PROGRESS"; polls++) {
      if (polls === maxPolls) {
        throw new Error("Timed out waiting for the Chrome Web Store to process the upload");
      }
      await this.sleep(pollIntervalMs);
      uploadState = (await this.fetchStatus()).lastAsyncUploadState;
    }

    if (uploadState !== "SUCCEEDED") {
      throw new Error(`Chrome Web Store upload failed with state ${uploadState}`);
    }
    return { crxVersion };
  }

  async publish() {
    const response = await this.#request("POST", `${BASE_URL}/v2/${this.itemPath}:publish`, {
      body: JSON.stringify({ publishType: "DEFAULT_PUBLISH" }),
      headers: { "Content-Type": "application/json" },
    });
    if (response.state === "REJECTED" || response.state === "CANCELLED") {
      throw new Error(`Chrome Web Store publish failed with state ${response.state}`);
    }
    return response;
  }

  async #request(method, url, { body, headers = {} } = {}) {
    const response = await this.fetch(url, {
      method,
      body,
      headers: { Authorization: `Bearer ${this.accessToken}`, ...headers },
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Chrome Web Store ${method} ${url} failed with status ${response.status}: ${text}`);
    }
    return text ? JSON.parse(text) : {};
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
