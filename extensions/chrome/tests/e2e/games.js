import { readChesscomEnd, toLichessExport, writeChesscomModal, writeChesscomMoves } from "../finished-games.js";
import { LICHESS_GAME_URL, readPage } from "./fixtures.js";

export async function answerAnalysisWith(serviceWorker, card) {
  await serviceWorker.evaluate((answer) => {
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

export async function reopenLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await openLichessGame(page, game, (html) =>
    html
      .replace('class="playing fixed-scroll"', "")
      .replace(/<\/section>/, '<section class="status">Checkmate • White is victorious</section></section>'),
  );
  await finishLichessGame(page, game);
}

export const LICHESS_WIDEST_COLUMN = 350;

export async function openFinishedLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await openLichessGame(page, game, (html) =>
    html
      .replace('class="playing fixed-scroll"', "")
      .replace(".round__side {", ".analyse__side {")
      .replace("margin-top: var(---block-gap);", "margin-top: 0;")
      .replace('<main class="round">', '<main class="analyse">')
      .replace('<aside class="round__side">', '<aside class="analyse__side">')
      .replace(/<\/section>/, '<section class="status">Checkmate • White is victorious</section></section>'),
  );
}

export async function finishLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await page
    .locator("main.round")
    .evaluate((round) =>
      round.insertAdjacentHTML(
        "beforeend",
        '<div class="rmoves"><div class="moves"><div class="result-wrap"><p class="result">½-½</p><p class="status">Game over</p></div></div></div>',
      ),
    );
}

async function setChesscomClocks(page, { clocks, side }) {
  await page.evaluate(
    ({ clocks, side }) => {
      const setClock = (place, colour) => {
        const clock = document.querySelector(`.clock-${place}`);
        clock.classList.remove("clock-white", "clock-black");
        clock.classList.add(`clock-${colour}`);
        clock.textContent = clocks[colour];
      };
      setClock("bottom", side);
      setClock("top", side === "white" ? "black" : "white");
      document.querySelector(".resign-button-component")?.remove();
    },
    { clocks, side },
  );
}

export async function finishChesscomGame(page, game) {
  const end = readChesscomEnd(game);
  await setChesscomClocks(page, end);
  await page.evaluate(
    ({ moves, modal }) => {
      document.querySelector(".board-layout-sidebar").insertAdjacentHTML("beforeend", moves);
      document.body.insertAdjacentHTML("beforeend", modal);
    },
    { moves: writeChesscomMoves(end), modal: writeChesscomModal(end) },
  );
}

export async function finishChesscomGameInFocusMode(page, game) {
  const end = readChesscomEnd(game);
  await setChesscomClocks(page, end);
  await page.evaluate(
    ({ line, timeControl, result }) => {
      document.querySelector(".board-layout-sidebar").replaceChildren();
      const board = document.createElement("wc-chess-board");
      board.game = {
        getLine: () => line,
        getResult: () => result,
        getVariant: () => "chess",
        timeControl: { get: () => timeControl, getType: () => "blitz" },
      };
      document.body.append(board);
    },
    {
      result: end.result,
      line: game.moves.split(" ").map((san, ply) => ({ san, time: Math.round(game.clocks[ply] * 10) })),
      timeControl: { baseTime: game.timeControl.initial * 1000, increment: game.timeControl.increment * 1000 },
    },
  );
}
