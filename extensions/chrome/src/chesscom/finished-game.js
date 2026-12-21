const USERNAME = "[data-test-element='user-tagline-username']";
const PLAYER_CONTROLS = ".resign-button-component, .draw-button-component";
const MAIN_LINE = /^0-\d+$/;
const TENTHS = 10;
const ENDINGS = {
  agreement: "agreement",
  checkmate: "checkmate",
  repetition: "repetition",
  resignation: "resignation",
  stalemate: "stalemate",
  timeout: "time",
};

export const getChesscomGameId = (location) => location.pathname.match(/(\d+)\/?$/)?.[1] ?? null;
export const isPlayingOnChesscom = (document) => document.querySelector(PLAYER_CONTROLS) !== null;
export const isChesscomGameOver = (document) => findWinner(document) !== null;

function findWinner(document) {
  const result = document.querySelector(".result-row .game-result")?.textContent.trim();
  if (result === "1-0") return "white";
  if (result === "0-1") return "black";
  return /^(?:½|1\/2)/.test(result ?? "") ? "nobody" : null;
}

const readName = (document, place) =>
  document.querySelector(`.player-${place} ${USERNAME}`)?.textContent.trim() ?? null;

export const readChesscomPlayer = (document) => readName(document, "bottom");

export function readFinishedChesscomGame(document, location, { wasPlaying, username = null }) {
  const winner = findWinner(document);
  const side = readSide(document);
  const id = getChesscomGameId(location);
  if (!winner || !side || id === null || !isOwnGame(document, { winner, side, wasPlaying, username })) return null;

  const moves = readMoves(document);
  const result = winner === "nobody" ? "drew" : winner === side ? "won" : "lost";
  return {
    site: "chesscom",
    id,
    side,
    result,
    ending: readEnding(document, { result, side, lastMove: moves.at(-1) ?? "" }),
    players: { you: readPlayer(document, "bottom"), opponent: readPlayer(document, "top") },
    moves,
    spent: readTimes(document),
    finalClocks: ["white", "black"].map((colour) => readClock(document, colour)),
  };
}

function readSide(document) {
  const clock = document.querySelector(".clock-bottom");
  if (clock?.classList.contains("clock-white")) return "white";
  return clock?.classList.contains("clock-black") ? "black" : null;
}

function isOwnGame(document, { winner, side, wasPlaying, username }) {
  if (document.documentElement.classList.contains("user-logged-out")) return false;
  const header = document.querySelector(".game-over-modal-header-component");
  const hasWon = header && !header.matches(".game-over-modal-header-whiteWon, .game-over-modal-header-blackWon");
  if (wasPlaying) return !header || winner === "nobody" || hasWon === (winner === side);
  const isYourName = username !== null && readChesscomPlayer(document)?.toLowerCase() === username.toLowerCase();
  return isYourName || (Boolean(hasWon) && winner === side);
}

function readMoves(document) {
  return Array.from(document.querySelectorAll("[data-node]"))
    .filter((node) => MAIN_LINE.test(node.getAttribute("data-node")))
    .map((node) => {
      const text = node.querySelector(".node-highlight-content")?.textContent.trim() ?? "";
      const piece = node.querySelector("[data-figurine]")?.getAttribute("data-figurine") ?? "";
      return text.endsWith("=") ? text + piece : piece + text;
    });
}

const readTimes = (document) =>
  Array.from(
    document.querySelectorAll("[data-move-list-el='timestamp'][data-time]"),
    (time) => Number(time.getAttribute("data-time")) / TENTHS,
  );

function readClock(document, colour) {
  const parts = document.querySelector(`.clock-component.clock-${colour}`)?.textContent.match(/\d+(?:[:.]\d+)+/)?.[0];
  return parts ? parts.split(":").reduce((total, part) => total * 60 + Number(part), 0) : NaN;
}

function readPlayer(document, place) {
  const player = document.querySelector(`.player-${place}`);
  const rating = player
    ?.querySelector(".rating-score-rating, [class*='cc-user-rating']")
    ?.textContent.match(/\d+/)?.[0];
  return {
    name: readName(document, place),
    rating: rating ? Number(rating) : null,
  };
}

function readEnding(document, { result, side, lastMove }) {
  const reason = document.querySelector(".game-over-modal-subtitle-text")?.getAttribute("href")?.split("#")[1];
  if (reason) return ENDINGS[reason] ?? "other";
  if (result === "drew") return "other";
  if (lastMove.endsWith("#")) return "checkmate";
  const loser = result === "won" ? (side === "white" ? "black" : "white") : side;
  return readClock(document, loser) === 0 ? "time" : "resignation";
}
