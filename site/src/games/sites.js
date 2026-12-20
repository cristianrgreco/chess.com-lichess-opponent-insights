import { fromChesscom } from "@insights/parsers/chesscom.js";
import { fromLichess } from "@insights/parsers/lichess.js";

const CHESSCOM = "https://api.chess.com/pub/player";
const LICHESS = "https://lichess.org";
const LICHESS_SPEEDS = "ultraBullet,bullet,blitz,rapid,classical";
const MOST_ARCHIVES = 6;

export const PROBLEMS = {
  notFound: "notFound",
  busy: "busy",
  offline: "offline",
  unfinished: "unfinished",
  notPublished: "notPublished",
  unsupported: "unsupported",
};

export class SiteError extends Error {
  constructor(problem) {
    super(`Couldn't read the games: ${problem}`);
    this.problem = problem;
  }
}

async function request(url, accept) {
  let response;
  try {
    response = await fetch(url, { headers: { Accept: accept } });
  } catch {
    throw new SiteError(PROBLEMS.offline);
  }
  if (response.ok) return response;
  if (response.status === 429) throw new SiteError(PROBLEMS.busy);
  throw new SiteError(response.status === 404 ? PROBLEMS.notFound : PROBLEMS.offline);
}

const readJson = async (url) => (await request(url, "application/json")).json();

const playerUrl = (username) => `${CHESSCOM}/${encodeURIComponent(username.toLowerCase())}`;

async function* readChesscomArchives(username) {
  const { archives = [] } = await readJson(`${playerUrl(username)}/games/archives`);
  for (const archive of archives.slice(-MOST_ARCHIVES).reverse()) {
    const { games = [] } = await readJson(archive);
    yield games.toSorted((a, b) => b.end_time - a.end_time);
  }
}

async function readChesscomGames({ username, most, speed }) {
  const games = [];
  for await (const archive of readChesscomArchives(username)) {
    games.push(
      ...archive
        .filter((game) => !speed || game.time_class === speed)
        .map((game) => fromChesscom(game, username))
        .filter(Boolean),
    );
    if (games.length >= most) break;
  }
  return games.slice(0, most);
}

async function readLichessGames({ username, most, speed }) {
  const params = new URLSearchParams({ max: most, clocks: true, perfType: speed ?? LICHESS_SPEEDS });
  const url = `${LICHESS}/api/games/user/${encodeURIComponent(username)}?${params}`;
  const text = await (await request(url, "application/x-ndjson")).text();
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => fromLichess(JSON.parse(line), { username }))
    .filter(Boolean);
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
  for await (const archive of readChesscomArchives(username)) {
    const json = archive.find(({ url }) => url.endsWith(`/${id}`));
    if (json) return fromChesscom(json, username) ?? unsupported();
  }
  throw new SiteError(PROBLEMS.notPublished);
}

function unsupported() {
  throw new SiteError(PROBLEMS.unsupported);
}
