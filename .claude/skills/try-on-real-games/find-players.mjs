const COUNTRIES = [
  "AR",
  "BR",
  "CA",
  "DE",
  "EG",
  "ES",
  "FR",
  "GB",
  "ID",
  "IN",
  "IT",
  "MX",
  "NG",
  "PH",
  "PL",
  "RU",
  "TR",
  "US",
];
const SPEEDS = ["bullet", "blitz", "rapid"];
const COLOURS = ["white", "black"];
const RECENT_SECONDS = 30 * 24 * 60 * 60;
const TOURNAMENT_PLAYERS = 200;
const PLAYERS_FROM_ONE_PLACE = 3;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function shuffle(list) {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

async function read(url, accept = "application/json") {
  const response = await fetch(url, { headers: { Accept: accept } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

async function* findChesscomPlayers() {
  for (const country of shuffle(COUNTRIES)) {
    const list = await fetch(`https://api.chess.com/pub/country/${country}/players`);
    if (list.status === 404) continue;
    if (!list.ok) return;
    const { players } = await list.json();
    for (const username of shuffle(players).slice(0, PLAYERS_FROM_ONE_PLACE)) {
      const response = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats`);
      if (response.status === 404) continue;
      if (!response.ok) return;
      const stats = await response.json();
      const oldest = Date.now() / 1000 - RECENT_SECONDS;
      const played = SPEEDS.filter((speed) => stats[`chess_${speed}`]?.last?.date > oldest);
      if (played.length === 0) continue;
      const gameType = pick(played);
      const { rating } = stats[`chess_${gameType}`].last;
      yield { site: "chesscom", username, gameType, colour: pick(COLOURS), rating };
    }
  }
}

async function* findLichessPlayers() {
  const { finished } = await (await read("https://lichess.org/api/tournament")).json();
  const usable = finished.filter(({ variant, perf }) => variant.key === "standard" && SPEEDS.includes(perf.key));
  for (const { id, perf } of shuffle(usable)) {
    const address = `https://lichess.org/api/tournament/${id}/results?nb=${TOURNAMENT_PLAYERS}`;
    const lines = (await (await read(address, "application/x-ndjson")).text()).split("\n").filter(Boolean);
    for (const { username, rating } of shuffle(lines.map((line) => JSON.parse(line))).slice(
      0,
      PLAYERS_FROM_ONE_PLACE,
    )) {
      yield { site: "lichess", username, gameType: perf.key, colour: pick(COLOURS), rating };
    }
  }
}

export const FINDERS = { chesscom: findChesscomPlayers, lichess: findLichessPlayers };
