import { useEffect, useState } from "react";
import { listChesscomArchives, readChesscomArchive, readJson } from "@/library/sites.js";

const MONTHS = 3;
const ENDINGS = { checkmated: "checkmate", resigned: "resignation", timeout: "time" };
const NAMES = { Bullet: "bullet", Blitz: "blitz", Rapid: "rapid", Classical: "classical", UltraBullet: "ultraBullet" };

async function readChesscom(username) {
  const archives = (await listChesscomArchives(username, 60_000)).slice(0, MONTHS);
  const found = {};
  for (const archive of archives.toReversed()) {
    for (const json of (await readChesscomArchive(archive, 60_000)).toReversed()) {
      if (!json.rated || json.rules !== "chess") continue;
      const isWhite = json.white.username.toLowerCase() === username.toLowerCase();
      const [you, opponent] = isWhite ? [json.white, json.black] : [json.black, json.white];
      (found[json.time_class] ??= []).push({
        id: json.url.split("/").pop(),
        at: json.end_time * 1000,
        result: you.result === "win" ? "won" : opponent.result === "win" ? "lost" : "drew",
        them: opponent.rating,
        rating: you.rating,
        lostBy: ENDINGS[you.result] ?? null,
      });
    }
  }
  const stats = await readJson(`https://api.chess.com/pub/player/${username.toLowerCase()}/stats`);
  return Object.fromEntries(
    Object.entries(found).map(([speed, points]) => {
      const best = stats[`chess_${speed}`]?.best;
      return [speed, { points, best: best && { rating: best.rating, at: best.date * 1000 } }];
    }),
  );
}

async function readLichess(username) {
  const all = await readJson(`https://lichess.org/api/user/${encodeURIComponent(username)}/rating-history`);
  return Object.fromEntries(
    all
      .filter(({ name, points }) => NAMES[name] && points.length > 0)
      .map(({ name, points }) => {
        const read = points.map(([year, month, day, rating]) => ({ at: Date.UTC(year, month, day, 12), rating }));
        return [NAMES[name], { points: read, best: read.reduce((a, b) => (b.rating > a.rating ? b : a)) }];
      }),
  );
}

export function useRatingHistory(players) {
  const [history, setHistory] = useState({});
  useEffect(() => {
    for (const [site, username] of players) {
      const read = site === "lichess" ? readLichess : readChesscom;
      read(username).then(
        (found) => setHistory((known) => ({ ...known, [site]: found })),
        (err) => console.log("Couldn't read the rating history", err),
      );
    }
  }, [players]);
  return history;
}
