import { createGame } from "../game.js";

const UNFINISHED = new Set(["created", "started", "aborted", "noStart", "unknownFinish"]);
const ENDINGS = {
  mate: "checkmate",
  resign: "resignation",
  timeout: "resignation",
  outoftime: "time",
  stalemate: "stalemate",
};

export const isFinishedOnLichess = (json) => !UNFINISHED.has(json.status);

export function fromLichess(json, { username, side: knownSide }) {
  if (json.variant !== "standard" || json.initialFen || !isFinishedOnLichess(json)) return null;
  const side = knownSide ?? (isPlayer(json.players.white, username) ? "white" : "black");
  const other = side === "white" ? "black" : "white";

  return createGame({
    site: "lichess",
    id: json.id,
    side,
    result: !json.winner ? "drew" : json.winner === side ? "won" : "lost",
    ending: ENDINGS[json.status] ?? "other",
    speed: json.speed,
    rated: json.rated,
    playedAt: json.lastMoveAt,
    players: { you: toPlayer(json.players[side]), opponent: toPlayer(json.players[other]) },
    timeControl: json.clock ? { initial: json.clock.initial, increment: json.clock.increment } : null,
    moves: json.moves ? json.moves.split(" ") : [],
    clocks: (json.clocks ?? []).map((centiseconds) => centiseconds / 100).slice(0, countMoves(json)),
  });
}

const countMoves = ({ moves }) => (moves ? moves.split(" ").length : 0);
const isPlayer = ({ user }, username) => user?.name.toLowerCase() === username?.toLowerCase();
const toPlayer = ({ user, rating = null, aiLevel }) => ({ name: user?.name ?? (aiLevel ? "Stockfish" : null), rating });
