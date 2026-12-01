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
 * `fetch` that throws an {@link UpstreamError} for non-2xx responses. The URL is logged without query
 * parameters, and request headers (which may contain credentials) are never logged.
 */
export async function fetchFromUpstream(platform, url, options = {}) {
  const response = await fetch(url, options);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.log(`${platform} ${url.split("?")[0]} responded with ${response.status}: ${body.slice(0, 300)}`);
    throw new UpstreamError(platform, response.status);
  }

  return response;
}
