const FINISHED = /^(?:1-0|0-1|1\/2-1\/2)$/;
const USUAL_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const NO_NAME = "?";
const HAS_ZONE = /GMT/;
const LONGEST_DAY_MS = 25 * 60 * 60_000;

let followedGame;
let isAnnouncing = false;

const findGame = () => document.querySelector("wc-chess-board")?.game;

function followGame() {
  const game = findGame();
  if (game === followedGame) return;
  followedGame = game;
  game?.on("all", announce);
  announce();
}

function announce() {
  if (isAnnouncing) return;
  isAnnouncing = true;
  queueMicrotask(() => {
    isAnnouncing = false;
    document.dispatchEvent(new Event("ca-board-changed"));
  });
}

function readEnd({ Date: day, EndTime }) {
  const date = day?.replaceAll(".", "/");
  if (EndTime) return HAS_ZONE.test(EndTime) ? Date.parse(`${date} ${EndTime}`) || null : null;
  return Date.now() - Date.parse(date) < LONGEST_DAY_MS ? Date.now() : null;
}

function describe(game) {
  const headers = game.getHeaders();
  const { White, Black, WhiteElo, BlackElo, FEN, EndDate } = headers;
  if (White === NO_NAME || Black === NO_NAME) return null;

  const timeControl = game.timeControl.get();
  const isStandard = game.getVariant() === "chess" && (!FEN || FEN === USUAL_START);
  const result = game.getResult();
  const canTryMoves = timeControl === null && !EndDate;
  const isFinished = isStandard && FINISHED.test(result) && !canTryMoves;
  return {
    username: window.context?.user?.username,
    white: { name: White, rating: Number(WhiteElo) || null },
    black: { name: Black, rating: Number(BlackElo) || null },
    isFlipped: game.getOptions().flipped,
    gameType: isStandard && timeControl ? game.timeControl.getType() : null,
    finished: isFinished
      ? {
          result,
          playedAt: readEnd(headers),
          timeControl,
          line: game.getLine(0).map(({ san, time }) => ({ san, time })),
        }
      : null,
  };
}

function answerQuestions() {
  document.addEventListener("ca-read-board", () => {
    const game = findGame();
    const description = game && describe(game);
    if (description) document.documentElement.dataset.caBoard = JSON.stringify(description);
  });

  new MutationObserver(followGame).observe(document.body, { childList: true, subtree: true });
  followGame();
}

function moveIntoThePage() {
  const script = document.createElement("script");
  script.src = window.chrome.runtime.getURL("src/chesscom/page-board.iife.js");
  script.addEventListener("load", () => script.remove());
  document.head.append(script);
}

const isOutsideThePage = Boolean(window.chrome?.runtime?.id);
if (isOutsideThePage) moveIntoThePage();
else answerQuestions();
