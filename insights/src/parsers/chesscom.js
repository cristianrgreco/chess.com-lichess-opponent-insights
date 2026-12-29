import { DEFAULT_POSITION } from "chess.js";
import { createGame } from "../game.js";

const DRAWS = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);
const ABORTED = "aborted";
const ENDINGS = {
  checkmated: "checkmate",
  resigned: "resignation",
  timeout: "time",
  stalemate: "stalemate",
  repetition: "repetition",
  agreed: "agreement",
  insufficient: "insufficient",
  "50move": "fiftyMoves",
  timevsinsufficient: "time",
};
const CLOCKS = /\[%clk (\d+):(\d+):([\d.]+)\]/g;

export function fromChesscom(json, username) {
  if (json.rules !== "chess" || startsElsewhere(json) || json.white.result === ABORTED) return null;
  const side = json.white.username.toLowerCase() === username.toLowerCase() ? "white" : "black";
  const [you, opponent] = side === "white" ? [json.white, json.black] : [json.black, json.white];
  const result = you.result === "win" ? "won" : DRAWS.has(you.result) ? "drew" : "lost";

  return createGame({
    site: "chesscom",
    id: json.url.split("/").pop(),
    side,
    result,
    ending: ENDINGS[result === "won" ? opponent.result : you.result] ?? "other",
    speed: json.time_class,
    rated: json.rated,
    playedAt: json.end_time * 1000,
    players: { you: toPlayer(you), opponent: toPlayer(opponent) },
    timeControl: parseTimeControl(json.time_control),
    moves: parseMoves(json.pgn),
    clocks: Array.from(
      json.pgn.matchAll(CLOCKS),
      ([, hours, minutes, seconds]) => hours * 3600 + minutes * 60 + +seconds,
    ),
  });
}

const startsElsewhere = ({ initial_setup: start }) => Boolean(start) && start !== DEFAULT_POSITION;
const toPlayer = ({ username, rating }) => ({ name: username, rating });

function parseTimeControl(text) {
  const [, initial, increment = 0] = text.match(/^(\d+)(?:\+([\d.]+))?$/) ?? [];
  return initial ? { initial: Number(initial), increment: Number(increment) } : null;
}

function parseMoves(pgn) {
  const movetext = pgn.split("\n\n").at(-1);
  return movetext
    .replace(/\{[^{}]*\}/g, " ")
    .split(/\s+/)
    .filter((token) => token && !/^\d+\.+$/.test(token) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token));
}
