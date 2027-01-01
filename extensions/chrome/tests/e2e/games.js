import { setBoard } from "./chesscom-board.js";
import { readChesscomClocks, toChesscomBoard, toLichessExport, writeChesscomModal } from "../finished-games.js";
import { LICHESS_GAME_URL, readPage } from "./fixtures.js";

export async function answerAnalysisWith(serviceWorker, card) {
  await serviceWorker.evaluate(async (answer) => {
    await chrome.storage.session.clear();
    chrome.offscreen.hasDocument = async () => false;
    chrome.offscreen.createDocument = async () => {};
    chrome.offscreen.closeDocument = async () => {};
    chrome.runtime.sendMessage = async () => answer;
  }, card);
}

export const LICHESS_EXPORT_URL = /^https:\/\/lichess\.org\/game\/export\//;

const SWAPPED_PLAYERS = { "player white": "player black", "player black": "player white" };

export async function openLichessGame(
  page,
  { side = "black", width = 340, theme = "dark" } = {},
  modify = (html) => html,
) {
  const html = readPage("lichess-game.html")
    .replace("width: 340px", `width: ${width}px`)
    .replace('class="dark"', `class="${theme}"`);
  const body = side === "white" ? html.replace(/player (?:white|black)/g, (player) => SWAPPED_PLAYERS[player]) : html;
  await page.route(LICHESS_GAME_URL, (route) => route.fulfill({ contentType: "text/html", body: modify(body) }));
  await page.goto(LICHESS_GAME_URL);
}

const RESULT =
  '<div class="rmoves"><div class="moves"><div class="result-wrap"><p class="result">½-½</p><p class="status">Game over</p></div></div></div>';

function describeFinishedGame(game) {
  const moves = Math.ceil(toLichessExport(game).moves.split(" ").length / 2);
  return `White (1500) played Black (1500) in a rated Blitz (3+2) game of chess. White won by checkmate after ${moves} moves. Click to replay, analyse, and discuss the game!`;
}

const finishOnTheServer = (html, game) =>
  html
    .replace("</head>", `<meta property="og:description" content="${describeFinishedGame(game)}" /></head>`)
    .replace('class="playing fixed-scroll"', "")
    .replace(/<\/section>/, '<section class="status">Checkmate • White is victorious</section></section>');

const drawResult = (result) =>
  document.addEventListener("DOMContentLoaded", () =>
    setTimeout(() => document.querySelector("main.round").insertAdjacentHTML("beforeend", result), 15),
  );

export async function reopenLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await openLichessGame(page, game, (html) =>
    finishOnTheServer(html, game).replace(
      "</body>",
      () => `<script>(${drawResult})(${JSON.stringify(RESULT)});</script></body>`,
    ),
  );
}

export const LICHESS_WIDEST_COLUMN = 350;

const PIECES_LOAD_MS = 100;

function rebuildAsLichessDoes(delay) {
  document.addEventListener("DOMContentLoaded", () =>
    setTimeout(() => {
      const side = document.querySelector(".analyse__side").cloneNode(true);
      document.querySelector("main.analyse").replaceChildren(side);
    }, delay),
  );
}

export async function openFinishedLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await openLichessGame(page, game, (html) =>
    finishOnTheServer(html, game)
      .replace(".round__side {", ".analyse__side {")
      .replace("margin-top: var(---block-gap);", "margin-top: 0;")
      .replace('<main class="round">', '<main class="analyse">')
      .replace('<aside class="round__side">', '<aside class="analyse__side">')
      .replace("</body>", () => `<script>(${rebuildAsLichessDoes})(${PIECES_LOAD_MS});</script></body>`),
  );
}

export async function finishLichessGame(page, game, answer = { json: toLichessExport(game) }) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill(answer));
  await page.locator("main.round").evaluate((round, result) => round.insertAdjacentHTML("beforeend", result), RESULT);
}

export async function finishChesscomGame(page, game) {
  await page.evaluate(
    ({ clocks, side, modal }) => {
      for (const [place, colour] of Object.entries({ bottom: side, top: side === "white" ? "black" : "white" })) {
        const clock = document.querySelector(`.clock-${place}`);
        clock.classList.remove("clock-white", "clock-black");
        clock.classList.add(`clock-${colour}`);
        clock.textContent = clocks[colour];
      }
      document.body.insertAdjacentHTML("beforeend", modal);
    },
    { side: game.side, clocks: readChesscomClocks(game), modal: writeChesscomModal(game) },
  );
  await page.evaluate(setBoard, { ...toChesscomBoard(game), speed: "blitz" });
}
