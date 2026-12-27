import fs from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { readChesscomEnd } from "../finished-games.js";

export function loadPage(name, modify) {
  const html = fs.readFileSync(path.join(import.meta.dirname, "..", "e2e", "pages", name), "utf8");
  const modified = modify ? modify(html) : html;
  if (modify && modified === html) {
    throw new Error("Page modification had no effect");
  }
  return new DOMParser().parseFromString(modified, "text/html");
}

export const signIn = (page, username = "MyUser") => void (page.documentElement.dataset.caUsername = username);

export function turnChesscomBoard(page, { areNamesLate = false } = {}) {
  const swap = (selector) => {
    const [top, bottom] = ["top", "bottom"].map((place) => page.querySelector(`.player-${place} ${selector}`));
    const belowBottom = bottom.nextSibling;
    const bottomPlayer = bottom.parentNode;
    top.replaceWith(bottom);
    bottomPlayer.insertBefore(top, belowBottom);
  };
  const names = page.querySelectorAll(".player-playerContent");
  const swapNames = () => {
    names.forEach((name) => name.classList.remove("v-leave-active"));
    swap(".player-playerContent");
  };
  swap(".clock-component");
  page.querySelectorAll(".clock-component").forEach((clock) => {
    clock.classList.toggle("clock-top");
    clock.classList.toggle("clock-bottom");
  });
  if (!areNamesLate) return swapNames();
  names.forEach((name) => name.classList.add("v-leave-active"));
  return swapNames;
}

export function enterTheatreMode(page) {
  for (const name of page.querySelectorAll("[data-test-element='user-tagline-username']")) {
    name.removeAttribute("data-test-element");
    name.className = "user-username-component user-tagline-compact-username";
  }
  page
    .querySelectorAll("[data-user-block-part='flag']")
    .forEach((flag) => flag.removeAttribute("data-user-block-part"));
}

export function enterFocusMode(page) {
  enterTheatreMode(page);
  page.querySelectorAll("[data-tab], .move-list-row").forEach((element) => element.remove());
}

export function setBoard(page, { gameType, variant = "chess", result = "*", timeControl, line = [] } = {}) {
  const board = page.querySelector("wc-chess-board") ?? page.body.appendChild(page.createElement("wc-chess-board"));
  board.game = {
    getLine: vi.fn(() => line),
    getResult: () => result,
    getVariant: () => variant,
    timeControl: {
      get: () => timeControl ?? (gameType ? { baseTime: 180_000, increment: 0 } : null),
      getType: () => gameType ?? "blitz",
    },
  };
  return board.game;
}

export function finishOnBoard(page, game) {
  const { result } = readChesscomEnd(game);
  const { initial, increment } = game.timeControl;
  const moves = game.moves.split(" ");
  return setBoard(page, {
    result,
    timeControl: { baseTime: initial * 1000, increment: increment * 1000 },
    line: moves.map((san, ply) => ({ san, time: Math.round(game.clocks[ply] * 10), fen: "position" })),
  });
}
