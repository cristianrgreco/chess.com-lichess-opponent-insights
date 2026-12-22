import fs from "node:fs";
import path from "node:path";

const FILE = path.join(import.meta.dirname, "e2e", "data", "finished-games.json");
const LICHESS_STATUS = { checkmate: "mate", resignation: "resign", time: "outoftime", stalemate: "stalemate" };
const CHESSCOM_REASONS = {
  time: "timeout",
  checkmate: "checkmate",
  resignation: "resignation",
  agreement: "agreement",
};
const opposite = (side) => (side === "white" ? "black" : "white");

const GAMES = JSON.parse(fs.readFileSync(FILE, "utf8"));
export const FINISHED_GAMES = GAMES.filter(({ needsTheEngine }) => !needsTheEngine);
export const finishedGame = (kind) => GAMES.find((game) => game.kind === kind);

const winnerOf = ({ side, result }) => ({ won: side, lost: opposite(side) })[result];

export function toLichessExport({ moves, clocks, ratings, timeControl, ...game }) {
  const player = (name, rating) => ({ user: { name, id: name.toLowerCase() }, rating });
  const [you, opponent] = [player("MyUser", ratings.you), player("OpponentName", ratings.opponent)];
  return {
    id: "abcd1234",
    variant: "standard",
    speed: "blitz",
    rated: true,
    status: LICHESS_STATUS[game.ending] ?? "draw",
    winner: winnerOf(game),
    players: game.side === "white" ? { white: you, black: opponent } : { white: opponent, black: you },
    clock: timeControl,
    moves,
    clocks: clocks.map((clock) => Math.round(clock * 100)),
  };
}

function toTimes(clocks, { initial, increment }) {
  return clocks.map((clock, ply) => (ply > 1 ? clocks[ply - 2] : initial) + increment - clock);
}

const formatClock = (seconds) =>
  seconds < 20
    ? `0:${seconds.toFixed(1).padStart(4, "0")}`
    : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function readChesscomEnd(game) {
  const moves = game.moves.split(" ");
  const times = toTimes(game.clocks, game.timeControl);
  const winner = winnerOf(game);
  const lastClock = (offset) => game.clocks.findLast((_, ply) => ply % 2 === offset);
  return {
    side: game.side,
    result: { white: "1-0", black: "0-1" }[winner] ?? "1/2-1/2",
    headerClass: !winner || game.result === "won" ? "" : `game-over-modal-header-${winner}Won`,
    reason: CHESSCOM_REASONS[game.ending] ?? "repetition",
    clocks: { white: formatClock(lastClock(0)), black: formatClock(lastClock(1)) },
    ratings: game.ratings,
    moves: moves.map((san, ply) => ({ san, ply, time: Math.round(times[ply] * 10) })),
  };
}

const FIGURINE = /^[NBRQK]/;

export function writeChesscomMoves({ moves, result }) {
  const node = ({ san, ply }) => {
    const [figurine = ""] = san.match(FIGURINE) ?? [];
    const icon = figurine ? `<span class="icon-font-chess" data-figurine="${figurine}"></span>` : "";
    return `<div data-node="0-${ply}" class="node ${ply % 2 ? "black" : "white"}-move main-line-ply"> <span class="node-highlight-content offset-for-annotation-icon">${icon}${san.slice(figurine.length)} </span></div>`;
  };
  const time = ({ ply, time: tenths }) =>
    `<div data-move-list-el="timestamp" data-ply="${ply + 1}" data-time="${tenths}" class="time-${ply % 2 ? "black" : "white"}">${tenths / 10}s</div>`;
  const rows = Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => moves.slice(i * 2, i * 2 + 2));
  return [
    ...rows.map(
      (row, i) =>
        `<div class="main-line-row move-list-row" data-whole-move-number="${i + 1}">${i + 1}. ${row.map(node).join(" ")} ${row.map(time).join("")}</div>`,
    ),
    `<div class="main-line-row move-list-row result-row"><span class="game-result">${result} </span></div>`,
  ].join("");
}

export const writeChesscomModal = ({ headerClass, reason }) => `
  <div class="game-over-modal-shell-container"><div class="game-over-modal-shell-content">
    <div class="game-over-modal-header-component ${headerClass}"><div class="game-over-modal-header-header">
      <div class="game-over-modal-title-component"><span>Game over</span></div>
      <div class="game-over-modal-subtitle-component"><div class="game-over-modal-subtitle-first-line">
        <a class="game-over-modal-subtitle-text" href="https://www.chess.com/article/view/how-chess-games-can-end-8-ways-explained#${reason}" target="_blank">reason</a>
      </div></div>
    </div></div>
  </div></div>`;
