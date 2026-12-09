const USERNAME_PATTERN = /^[A-Za-z0-9_-]{1,50}$/;

export function isUsername(value) {
  return typeof value === "string" && USERNAME_PATTERN.test(value);
}

export function trimmed(value) {
  return typeof value === "string" ? value.trim() : value;
}

export function getHeader(event, name) {
  const headers = event.headers ?? {};
  const key = Object.keys(headers).find((aKey) => aKey.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}
