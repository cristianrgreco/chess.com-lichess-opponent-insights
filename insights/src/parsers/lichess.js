import { createGame } from "../game.js";

const UNFINISHED = new Set(["created", "started", "aborted", "noStart"]);
const UNKNOWN = "unknownFinish";
const ENDINGS = {
  mate: "checkmate",
  resign: "resignation",
  outoftime: "time",
  stalemate: "stalemate",
  draw: "agreement",
  [UNKNOWN]: "unknown",
};

const isFinishedOnLichess = ({ status, winner }) => !UNFINISHED.has(status) && (status !== UNKNOWN || Boolean(winner));
const endsInMate = ({ moves }) => Boolean(moves.at(-1)?.san.endsWith("#"));

export function fromLichess(json, { username, side: knownSide }) {
  if (json.variant !== "standard" || json.initialFen || !isFinishedOnLichess(json)) return null;
  const side = knownSide ?? (isPlayer(json.players.white, username) ? "white" : "black");
  const other = side === "white" ? "black" : "white";
  const moves = json.moves ? json.moves.split(" ") : [];
  const clocks = (json.clocks ?? []).map((centiseconds) => centiseconds / 100);

  const game = createGame({
    site: "lichess",
    id: json.id,
    side,
    result: !json.winner ? "drew" : json.winner === side ? "won" : "lost",
    ending: ENDINGS[json.status] ?? "other",
    speed: json.speed,
    rated: json.rated,
    change: json.players[side].ratingDiff ?? null,
    playedAt: json.lastMoveAt,
    players: { you: toPlayer(json.players[side]), opponent: toPlayer(json.players[other]) },
    mayBerserk: json.source === "arena",
    timeControl: json.clock ? { initial: json.clock.initial, increment: json.clock.increment } : null,
    moves,
    clocks: clocks.slice(0, moves.length),
    finalClock: clocks[moves.length] ?? null,
  });
  const isUnseenMate = game?.ending === "unknown" && endsInMate(game);
  return isUnseenMate ? { ...game, ending: "checkmate" } : game;
}

const isPlayer = ({ user }, username) => user?.name.toLowerCase() === username?.toLowerCase();
const toPlayer = ({ user, name = null, rating = null, aiLevel }) => ({
  name: user?.name ?? name ?? (aiLevel ? "Stockfish" : null),
  rating,
});
