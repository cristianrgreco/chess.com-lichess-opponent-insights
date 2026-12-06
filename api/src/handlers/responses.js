import corsHeaders from "./cors-headers.js";

export function response(statusCode, body) {
  if (body === undefined) {
    return { statusCode, headers: corsHeaders };
  }
  return {
    statusCode,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function errorResponse(statusCode, message) {
  return response(statusCode, { message });
}

/**
 * Wraps a handler to log the status it responded with and how long it took, e.g. "Responded 200 in 2345 ms", so
 * success rates can be measured (see the README).
 */
export function withResponseLog(handler) {
  return async (event) => {
    const started = Date.now();
    let status = "error"; // the handler threw, so Lambda responds with an error
    try {
      const result = await handler(event);
      status = result.statusCode;
      return result;
    } finally {
      console.log(`Responded ${status} in ${Date.now() - started} ms`);
    }
  };
}
