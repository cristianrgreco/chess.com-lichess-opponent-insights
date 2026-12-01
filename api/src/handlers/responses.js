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
