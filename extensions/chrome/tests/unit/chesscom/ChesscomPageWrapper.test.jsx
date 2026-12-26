import { act, cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import * as api from "@/shared/api.js";
import { createAnalytics } from "../../analytics.js";
import { finishedGame, readChesscomEnd, writeChesscomModal, writeChesscomMoves } from "../../finished-games.js";
import { createStorageArea } from "../chrome-storage.js";
import { loadPage } from "../page-fixtures.js";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
}));

const LONG_ENOUGH_TO_SETTLE_MS = 300;
const BETWEEN_STAGES_MS = 60;
const SIDES = { "clock-white": "clock-black", "clock-black": "clock-white" };

const { i18n } = chrome;
const page = document.createElement("div");
const opponents = () => api.fetchUserAnalytics.mock.calls.map(([, name, colour]) => [name, colour]);
const isOpen = () => document.querySelector(".ca_chesscom").dataset.open === "true";
const clickHandle = () => act(async () => document.querySelector(".ca_chesscom__handle").click());

const nameAt = (place) => page.querySelector(`.player-${place} [data-test-element='user-tagline-username']`);
const settle = () => act(async () => vi.advanceTimersByTimeAsync(LONG_ENOUGH_TO_SETTLE_MS));

async function meet(opponent) {
  await act(async () => {
    nameAt("top").textContent = opponent;
  });
  await settle();
}

function swapClocks() {
  for (const clock of page.querySelectorAll(".clock-component")) {
    clock.className = clock.className.replace(/clock-(?:white|black)/, (side) => SIDES[side]);
    clock.textContent = `${clock.textContent} `;
  }
}

const contentAt = (place) => page.querySelector(`.player-${place} .player-playerContent`);

function startTurningBoard() {
  swapClocks();
  for (const place of ["top", "bottom"]) contentAt(place).classList.add("v-leave-from", "v-leave-active");
}

function replaceName(place, name) {
  nameAt(place).textContent = name;
  contentAt(place).classList.remove("v-leave-from", "v-leave-active");
}

async function turnBoard() {
  const [top, bottom] = [nameAt("top").textContent, nameAt("bottom").textContent];
  const stages = [startTurningBoard, () => replaceName("top", bottom), () => replaceName("bottom", top)];
  for (const stage of stages) {
    await act(async () => {
      stage();
      await vi.advanceTimersByTimeAsync(BETWEEN_STAGES_MS);
    });
  }
}

async function open({ ownUsername, change = () => {} } = {}) {
  cleanup();
  api.fetchUserAnalytics.mockClear();
  const items = ownUsername ? { chesscomUsername: ownUsername } : {};
  vi.stubGlobal("chrome", { ...chrome, storage: { local: createStorageArea(items) } });
  page.innerHTML = loadPage("chesscom-game.html").body.innerHTML;
  await change();
  render(<ChesscomPageWrapper />);
  await act(async () => {});
}

async function moveTo(path) {
  await act(async () => {
    window.history.pushState(null, "", path);
    navigation.dispatchEvent(new Event("currententrychange"));
  });
  await settle();
}

beforeEach(async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/game/live/123");
  vi.stubGlobal("navigation", new EventTarget());
  vi.stubGlobal("chrome", { i18n });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
  document.body.append(page);
  await open();
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

test("shows insights about the opponent on the page", () => {
  expect(screen.getByRole("heading", { name: "OpponentName" })).toBeInTheDocument();
});

test("stays open while the next opponent loads", async () => {
  expect(isOpen()).toEqual(true);
  api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));

  await meet("AnotherOpponent");

  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
  expect(screen.getByText("Looking up their games")).toBeInTheDocument();
  expect(isOpen()).toEqual(true);
});

test("settles the sections only for an opponent whose outline was visible", async () => {
  const settling = () => document.querySelector(".ca_chesscom__insights--settling");
  expect(settling()).not.toBeInTheDocument();

  await meet("AnotherOpponent");
  expect(settling()).toBeInTheDocument();

  await clickHandle();
  await meet("ThirdOpponent");
  expect(settling()).not.toBeInTheDocument();
});

test("stays closed for the next opponent if it was closed", async () => {
  await clickHandle();
  expect(isOpen()).toEqual(false);

  await meet("AnotherOpponent");

  expect(screen.getByText("AnotherOpponent", { selector: "h1" })).toBeInTheDocument();
  expect(isOpen()).toEqual(false);
});

test("stays closed if it was closed before a game against a guest", async () => {
  await clickHandle();
  await meet("Guest1498091042");

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(false);
});

test("opens for the next opponent if the last one failed to load", async () => {
  api.fetchUserAnalytics.mockRejectedValueOnce(new Error("Failed"));
  cleanup();
  render(<ChesscomPageWrapper />);
  await act(async () => {});
  expect(isOpen()).toEqual(false);

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(true);
});

test("goes away when the next opponent is a guest", async () => {
  await meet("Guest1498091042");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away when the next opponent's name can't be a username", async () => {
  await meet("Gotham Chess");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away when the next game is against a bot", async () => {
  await moveTo("/game/computer/123");
  await meet("Grook");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away when the address shows that the opponent is a bot, even if nothing on the page changes", async () => {
  await meet("Grook");
  await moveTo("/game/computer/123");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away on the page for playing bots", async () => {
  await moveTo("/play/computer");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("doesn't look up a bot that is still on the board when the next game's address arrives", async () => {
  await moveTo("/game/computer/123");
  await meet("Grook");
  api.fetchUserAnalytics.mockClear();

  await moveTo("/game/live/456");
  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
  expect(api.fetchUserAnalytics).not.toHaveBeenCalled();

  await meet("AnotherOpponent");
  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
});

test("keeps the last opponent until the next game has an address", async () => {
  await moveTo("/play/online/new");
  await meet("AnotherOpponent");
  expect(screen.getByRole("heading", { name: "OpponentName" })).toBeInTheDocument();
  expect(isOpen()).toEqual(true);

  await moveTo("/game/live/456");
  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
  expect(isOpen()).toEqual(true);
});

test("looks up the next opponent when Chess.com replaces the player's elements", async () => {
  await act(async () => {
    const player = page.querySelector(".player-top");
    const next = player.cloneNode(true);
    next.querySelector("[data-test-element='user-tagline-username']").textContent = "AnotherOpponent";
    next.querySelector(".clock-top").classList.replace("clock-white", "clock-black");
    player.replaceWith(next);
  });
  await settle();

  expect(opponents()).toEqual([
    ["OpponentName", "white"],
    ["AnotherOpponent", "black"],
  ]);
});

test("waits for the flag while Chess.com is looking for an opponent, in any language", async () => {
  const flag = page.querySelector(".player-top [data-user-block-part='flag']");
  flag.remove();
  await meet("Adversario");
  expect(opponents()).toEqual([["OpponentName", "white"]]);

  page.querySelector(".player-top .cc-user-block-component").append(flag);
  await meet("AnotherOpponent");

  expect(opponents()).toEqual([
    ["OpponentName", "white"],
    ["AnotherOpponent", "white"],
  ]);
});

test("looks up the opponent once, even if the player's own name arrives later", async () => {
  await open({ change: () => (nameAt("bottom").textContent = "Player") });

  await act(async () => (nameAt("bottom").textContent = "MyUser"));
  await settle();

  expect(opponents()).toEqual([["OpponentName", "white"]]);
});

describe("when the board is turned round", () => {
  test("keeps showing the opponent of a player it knows", async () => {
    await open({ ownUsername: "myuser" });

    await turnBoard();
    await settle();

    expect(opponents()).toEqual([["OpponentName", "white"]]);
    expect(screen.getByRole("heading", { name: "OpponentName" })).toBeInTheDocument();
  });

  test("waits for the names, however long the tab stays in the background", async () => {
    await act(async () => startTurningBoard());
    await settle();

    expect(opponents()).toEqual([["OpponentName", "white"]]);
  });

  test("never looks up the player while the page loads with the board the other way round", async () => {
    await open({ ownUsername: "MyUser", change: turnBoard });
    expect(opponents()).toEqual([["OpponentName", "white"]]);

    await turnBoard();
    await settle();

    expect(opponents()).toEqual([["OpponentName", "white"]]);
  });

  test("recognises the player from the next game on, once their name is saved", async () => {
    await chrome.storage.local.set({ chesscomUsername: "MyUser" });
    await moveTo("/game/live/456");

    await turnBoard();
    await settle();

    expect(opponents()).toEqual([["OpponentName", "white"]]);
  });

  test("looks up the player at the top of somebody else's game, but only when the board stops turning", async () => {
    for (let turn = 0; turn < 5; turn++) await turnBoard();
    expect(opponents()).toEqual([["OpponentName", "white"]]);

    await settle();

    expect(opponents()).toEqual([
      ["OpponentName", "white"],
      ["MyUser", "black"],
    ]);
  });

  test("still looks up the same opponent for a rematch with the other colour", async () => {
    await open({ ownUsername: "MyUser" });

    await act(async () => swapClocks());
    await moveTo("/game/live/456");

    expect(opponents()).toEqual([
      ["OpponentName", "white"],
      ["OpponentName", "black"],
    ]);
  });
});

describe("after a game", () => {
  const LONG_ENOUGH_FOR_THE_CARD_MS = 1000;
  const card = {
    words: { title: "It came down to move 6", text: "They took your knight.", button: "See move 6" },
    position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    side: "black",
    address: "https://chessgameinsights.com/chesscom/1#side=black",
  };
  const review = () => screen.queryByRole("region", { name: "Review" });
  let sendMessage;

  async function openGame({ isPlaying }) {
    cleanup();
    page.innerHTML = loadPage("chesscom-game.html").body.innerHTML;
    if (!isPlaying) page.querySelector(".resign-button-component").remove();
    render(<ChesscomPageWrapper />);
    await act(async () => {});
  }

  async function finish() {
    const end = readChesscomEnd(finishedGame("whereTurned"));
    await act(async () => {
      page.querySelector(".resign-button-component")?.remove();
      page.insertAdjacentHTML("beforeend", writeChesscomMoves(end) + writeChesscomModal(end));
    });
    await act(async () => vi.advanceTimersByTimeAsync(LONG_ENOUGH_FOR_THE_CARD_MS));
  }

  beforeEach(async () => {
    window.history.replaceState(null, "", "/game/live/1");
    sendMessage = vi.fn(async ({ action }) => (action === "FIND_POSTGAME_CARD" ? card : undefined));
    const onMessage = { addListener() {}, removeListener() {} };
    vi.stubGlobal("chrome", { ...chrome, runtime: { id: "extension", onMessage, sendMessage } });
    await openGame({ isPlaying: true });
  });

  test("shows the card until the next game starts", async () => {
    await finish();
    expect(review()).toHaveTextContent("It came down to move 6");

    await act(async () => {
      window.history.pushState(null, "", "/game/live/2");
      page.querySelector(".result-row").remove();
    });

    expect(review()).not.toBeInTheDocument();
  });

  test("shows the card again after a reload, once it knows the player's name", async () => {
    await finish();
    await openGame({ isPlaying: false });
    expect(review()).not.toBeInTheDocument();

    await finish();

    expect(review()).toHaveTextContent("It came down to move 6");
  });

  test("shows no card for somebody else's game", async () => {
    await openGame({ isPlaying: false });
    await finish();

    expect(review()).not.toBeInTheDocument();
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
