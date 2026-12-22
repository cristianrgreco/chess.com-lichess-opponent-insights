export const PLATFORM = "lichess";
export const LICHESS_API = "https://lichess.org/api";

export function userUrl(username) {
  return `${LICHESS_API}/user/${encodeURIComponent(username)}`;
}

export function authorisationHeaders(authorisation) {
  return authorisation ? { Authorization: authorisation } : {};
}
