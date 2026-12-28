import { AsyncLocalStorage } from "node:async_hooks";

export class UpstreamError extends Error {
  constructor(platform, status, message = `${platform} responded with status ${status}`) {
    super(message);
    this.name = "UpstreamError";
    this.platform = platform;
    this.status = status;
  }
}

export const timeouts = {
  requestMs: 10_000,
  lichessGameExportMs: 15_000,
  lichessSettleMs: 5_000,
  lichessStatsMs: 3_000,
  lichessAnalysedGamesMs: 3_000,
  chesscomStatsMs: 3_000,
  chesscomGamesMs: 10_000,
  deadlineMs: 25_000,
};

const USER_AGENT = "ChessOpponentInsights (+https://chessgameinsights.com)";

const deadline = new AsyncLocalStorage();

export function withDeadline(fn) {
  return deadline.run(AbortSignal.timeout(timeouts.deadlineMs), fn);
}

export function isTimeout(err) {
  return err?.name === "TimeoutError" || (err instanceof UpstreamError && err.status === 504);
}

export function shouldStopAsking(err) {
  return isTimeout(err) || (err instanceof UpstreamError && err.status === 429);
}

export async function fetchFromUpstream(platform, url, { timeoutMs = timeouts.requestMs, ...options } = {}) {
  const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), deadline.getStore(), options.signal].filter(Boolean));
  const request = `${platform} ${url.split("?")[0]}`;
  const headers = { "User-Agent": USER_AGENT, ...options.headers };
  const started = Date.now();

  let response;
  try {
    response = await fetch(url, { ...options, headers, signal });
  } catch (err) {
    if (isTimeout(err)) {
      console.log(`${request} timed out after ${Date.now() - started} ms`);
      throw new UpstreamError(platform, 504, `${platform} took too long to respond`);
    }
    throw err;
  }

  console.log(`${request} answered ${response.status} in ${Date.now() - started} ms`);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.log(`${request} responded with ${response.status}: ${body.slice(0, 300)}`);
    throw new UpstreamError(platform, response.status);
  }

  return response;
}
