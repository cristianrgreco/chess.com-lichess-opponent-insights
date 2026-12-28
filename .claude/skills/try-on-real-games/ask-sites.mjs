import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const USER_AGENT = "chess-games-sample";
const KEPT_HEADERS = ["content-type", "date", "last-modified"];
const TIMED_OUT = "TimeoutError";
const NOT_FOUND = 404;
const REFUSED = 429;
const TELLS_WHEN = "since";

const siteOf = (url) => (new URL(url).hostname.endsWith("lichess.org") ? "lichess" : "chesscom");

function nameAnswer(url) {
  const address = new URL(url);
  address.searchParams.delete(TELLS_WHEN);
  return `${createHash("sha1").update(address.href).digest("hex")}.json`;
}

export function keepAnswers(folder) {
  mkdirSync(folder, { recursive: true });
  const askSite = globalThis.fetch;
  const refused = new Set();
  let requests = 0;

  async function ask(site, url, options) {
    requests++;
    const response = await askSite(url, { ...options, headers: { ...options.headers, "User-Agent": USER_AGENT } });
    if (response.status === REFUSED) refused.add(site);
    const headers = Object.fromEntries([...response.headers].filter(([name]) => KEPT_HEADERS.includes(name)));
    return { status: response.status, headers, body: await response.text() };
  }

  async function askOnce(url, options) {
    const file = path.join(folder, nameAnswer(url));
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
    const site = siteOf(url);
    if (refused.has(site)) return { status: REFUSED, headers: {}, body: "" };
    const answer = await ask(site, url, options).catch((err) => {
      if (err.name !== TIMED_OUT) throw err;
      return { timedOut: true };
    });
    if (answer.timedOut || answer.status < 400 || answer.status === NOT_FOUND) {
      writeFileSync(file, JSON.stringify(answer));
    }
    return answer;
  }

  globalThis.fetch = async (url, options = {}) => {
    const { timedOut, status, headers, body } = await askOnce(url, options);
    if (timedOut) throw new DOMException("The site took too long to answer", TIMED_OUT);
    return new Response(body, { status, headers });
  };

  return { hasRefused: (site) => refused.has(site), requests: () => requests };
}
