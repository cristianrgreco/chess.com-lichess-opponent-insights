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

export function withResponseLog(handler) {
  return async (event) => {
    const started = Date.now();
    let status = "error";
    try {
      const result = await handler(event);
      status = result.statusCode;
      return result;
    } finally {
      console.log(`Responded ${status} in ${Date.now() - started} ms`);
    }
  };
}
