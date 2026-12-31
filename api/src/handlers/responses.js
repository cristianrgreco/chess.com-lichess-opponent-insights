import corsHeaders from "./cors-headers.js";

const NEVER_KEPT = { "Cache-Control": "no-store" };

export function response(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  };
}

export function errorResponse(statusCode, message) {
  return response(statusCode, { message }, NEVER_KEPT);
}

export function withResponseLog(handler, record = () => {}) {
  return async (event) => {
    const started = Date.now();
    let status = "error";
    try {
      const result = await handler(event);
      status = result.statusCode;
      return result;
    } finally {
      const ms = Date.now() - started;
      console.log(`Responded ${status} in ${ms} ms`);
      record(event, { status, ms });
    }
  };
}
