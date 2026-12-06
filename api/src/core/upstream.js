import { AsyncLocalStorage } from "node:async_hooks";

/**
 * A non-successful response from an upstream chess platform. The handler maps `status` onto the
 * status the API responds with.
 */
export class UpstreamError extends Error {
  constructor(platform, status, message = `${platform} responded with status ${status}`) {
    super(message);
    this.name = "UpstreamError";
    this.platform = platform;
    this.status = status;
  }
}

/**
 * Upstreams occasionally stall rather than fail. Without timeouts a stalled request hangs until API
 * Gateway gives up after 29 seconds, with a 504 that has no CORS headers, so the extension can't even
 * read it. Tests may lower these.
 */
export const timeouts = {
  // Longest wait for any one request, including reading its body
  requestMs: 10_000,
  // Lichess's game export usually takes ~2s, but at times up to ~10.7s before completing normally
  lichessGameExportMs: 15_000,
  // Longest wait for all the requests made to answer one API request, leaving time to respond
  deadlineMs: 25_000,
};

const deadline = new AsyncLocalStorage();

/**
 * Runs `fn`, aborting any upstream requests it makes that are still in progress after `timeouts.deadlineMs`.
 */
export function withDeadline(fn) {
  return deadline.run(AbortSignal.timeout(timeouts.deadlineMs), fn);
}

export function isTimeout(err) {
  return err?.name === "TimeoutError" || (err instanceof UpstreamError && err.status === 504);
}

/**
 * `fetch` that throws an {@link UpstreamError} for non-2xx responses, and a 504 one when the platform
 * takes too long to respond. The URL is logged without query parameters, and request headers (which may
 * contain credentials) are never logged.
 *
 * @param options `fetch` options, plus `timeoutMs` to wait longer (or less) than `timeouts.requestMs`
 */
export async function fetchFromUpstream(platform, url, { timeoutMs = timeouts.requestMs, ...options } = {}) {
  const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), deadline.getStore(), options.signal].filter(Boolean));

  let response;
  try {
    response = await fetch(url, { ...options, signal });
  } catch (err) {
    if (isTimeout(err)) {
      console.log(`${platform} ${url.split("?")[0]} timed out`);
      throw new UpstreamError(platform, 504, `${platform} took too long to respond`);
    }
    throw err;
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.log(`${platform} ${url.split("?")[0]} responded with ${response.status}: ${body.slice(0, 300)}`);
    throw new UpstreamError(platform, response.status);
  }

  return response;
}
