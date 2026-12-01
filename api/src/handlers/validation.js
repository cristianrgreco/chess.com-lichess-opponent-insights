// Lichess and Chess.com usernames are letters, digits, underscores and hyphens
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{1,50}$/;

export function isUsername(value) {
  return typeof value === "string" && USERNAME_PATTERN.test(value);
}

export function trimmed(value) {
  return typeof value === "string" ? value.trim() : value;
}

/** Header names are case-insensitive, and API Gateway passes them on as the client sent them. */
export function getHeader(event, name) {
  const headers = event.headers ?? {};
  const key = Object.keys(headers).find((aKey) => aKey.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}
