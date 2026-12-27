import fs from "node:fs";
import path from "node:path";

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
  page.querySelectorAll("[data-tab]").forEach((tab) => tab.remove());
}

export function setBoard(page, { gameType, variant = "chess" } = {}) {
  const board = page.querySelector("wc-chess-board") ?? page.body.appendChild(page.createElement("wc-chess-board"));
  board.game = {
    getVariant: () => variant,
    timeControl: { get: () => (gameType ? { baseTime: 1, increment: 0 } : null), getType: () => gameType ?? "blitz" },
  };
}
