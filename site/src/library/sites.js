import { fromChesscom } from "@insights/parsers/chesscom.js";
import { fromLichess } from "@insights/parsers/lichess.js";

const CHESSCOM = "https://api.chess.com/pub/player";
const LICHESS = "https://lichess.org";
const LICHESS_SPEEDS = "ultraBullet,bullet,blitz,rapid,classical";
const MOST_ARCHIVES = 6;
const BUSY_MS = 60_000;
const LONGEST_WAIT_MS = 20_000;
const STARTED_TOGETHER_MS = 60_000;

export const PROBLEMS = {
  notFound: "notFound",
  busy: "busy",
  offline: "offline",
  noAnswer: "noAnswer",
  unfinished: "unfinished",
  notPublished: "notPublished",
  unsupported: "unsupported",
  unknown: "unknown",
};

export class SiteError extends Error {
  constructor(problem, answer = null) {
    super(`Couldn't read the games: ${problem}`);
    this.problem = problem;
    this.answer = answer === null ? null : String(answer);
  }
}

export const problemOf = (err, otherwise = PROBLEMS.unknown) => (err instanceof SiteError ? err.problem : otherwise);

const queues = new Map();
const busyUntil = new Map();

function oneAtATime(site, ask) {
  const answer = (queues.get(site) ?? Promise.resolve()).then(ask);
  queues.set(
    site,
    answer.catch(() => {}),
  );
  return answer;
}

const request = (url, accept) =>
  oneAtATime(new URL(url).host, async () => {
    const { host } = new URL(url);
    if (Date.now() < (busyUntil.get(host) ?? 0)) throw new SiteError(PROBLEMS.busy);
    try {
      const response = await fetch(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(LONGEST_WAIT_MS) });
      if (response.ok) return await response.text();
      if (response.status !== 429) {
        throw new SiteError(response.status === 404 ? PROBLEMS.notFound : PROBLEMS.noAnswer, response.status);
      }
      busyUntil.set(host, Date.now() + BUSY_MS);
      throw new SiteError(PROBLEMS.busy, response.status);
    } catch (err) {
      if (err instanceof SiteError) throw err;
      throw new SiteError(navigator.onLine ? PROBLEMS.noAnswer : PROBLEMS.offline, err.name);
    }
  });

const readJson = async (url) => JSON.parse(await request(url, "application/json"));

const playerUrl = (username) => `${CHESSCOM}/${encodeURIComponent(username.toLowerCase())}`;

function startOf(archive) {
  const [year, month] = archive.split("/").slice(-2).map(Number);
  return Date.UTC(year, month - 1);
}

async function listChesscomArchives(username, before = Infinity) {
  const { archives = [] } = await readJson(`${playerUrl(username)}/games/archives`);
  return archives.filter((archive) => startOf(archive) < before).reverse();
}

async function readChesscomArchive(archive) {
  const { games = [] } = await readJson(archive);
  return games.toSorted((a, b) => b.end_time - a.end_time);
}

async function readChesscomGames({ username, most, before = Infinity }) {
  const archives = await listChesscomArchives(username, before);
  const games = [];
  for (const archive of archives.slice(0, MOST_ARCHIVES)) {
    for (const json of await readChesscomArchive(archive)) {
      const endedAt = json.end_time * 1000;
      const game = endedAt < before ? fromChesscom(json, username) : null;
      if (game?.moves.length > 0 && games.push(game) === most) return { games, next: endedAt };
    }
  }
  return { games, next: archives.length > MOST_ARCHIVES ? startOf(archives[MOST_ARCHIVES - 1]) : null };
}

async function readLichessGames({ username, most, before, since }) {
  const params = new URLSearchParams({ max: most, clocks: true, perfType: LICHESS_SPEEDS });
  if (before) params.set("until", before);
  if (since) params.set("since", since - STARTED_TOGETHER_MS);
  const url = `${LICHESS}/api/games/user/${encodeURIComponent(username)}?${params}`;
  const found = (await request(url, "application/x-ndjson"))
    .split("\n")
    .filter(Boolean)
    .slice(0, most)
    .map((line) => JSON.parse(line));
  return {
    games: found.map((json) => fromLichess(json, { username })).filter((game) => game?.moves.length > 0),
    next: found.length === most ? found.at(-1).createdAt - 1 : null,
    since: found[0]?.createdAt,
  };
}

export const readGames = ({ site, ...options }) =>
  site === "lichess" ? readLichessGames(options) : readChesscomGames(options);

export async function readGame({ site, id, username, side }) {
  if (site === "lichess") {
    const json = await readJson(`${LICHESS}/game/export/${id}?clocks=true`);
    if (["created", "started"].includes(json.status)) throw new SiteError(PROBLEMS.unfinished);
    return fromLichess(json, { username, side }) ?? unsupported();
  }
  if (!username) throw new SiteError(PROBLEMS.notFound);
  for (const archive of (await listChesscomArchives(username)).slice(0, MOST_ARCHIVES)) {
    const json = (await readChesscomArchive(archive)).find(({ url }) => url.endsWith(`/${id}`));
    if (json) return fromChesscom(json, username) ?? unsupported();
  }
  throw new SiteError(PROBLEMS.notPublished);
}

function unsupported() {
  throw new SiteError(PROBLEMS.unsupported);
}
