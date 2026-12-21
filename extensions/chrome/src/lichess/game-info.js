const GAME_TYPES_BY_MAX_SECONDS = [
  [29, "ultraBullet"],
  [179, "bullet"],
  [479, "blitz"],
  [1499, "rapid"],
  [Infinity, "classical"],
];
const MINUTES_BY_FRACTION = { "¼": 0.25, "½": 0.5, "¾": 0.75 };
const CLOCK_PATTERN = /(\d+(?:\.\d+)?|[¼½¾])\+(\d+)/;
const MOVES_IN_A_TYPICAL_GAME = 40;

export function isLichessGamePage(document) {
  return document.querySelector("body.playing main.round") !== null;
}

const readUser = (document) => document.querySelector("#user_tag")?.textContent.trim();

const readPlayers = (document) =>
  Array.from(document.querySelectorAll(".game__meta .player .user-link"))
    .map((userLink) => ({
      name: userLink.getAttribute("href")?.split("/").pop(),
      colour: userLink.closest(".player").classList.contains("white") ? "white" : "black",
    }))
    .filter(({ name }) => name);

const isNamed = (user) => (player) => player.name.toLowerCase() === user?.toLowerCase();

export function readOwnFinishedGame(document) {
  const user = readUser(document);
  const isFinished = document.querySelector("main.analyse .analyse__side .game__meta .status") !== null;
  const you = isFinished ? readPlayers(document).find(isNamed(user)) : null;
  const gameType = getGameType(document.querySelector(".game__meta .header .setup"));
  return you && gameType ? { user, opponentColour: you.colour === "white" ? "black" : "white" } : null;
}

export function getLichessGameInfo(document) {
  const user = readUser(document);
  const opponent = readPlayers(document).find((player) => !isNamed(user)(player));
  const gameType = getGameType(document.querySelector(".game__meta .header .setup"));

  if (!user || !opponent || !gameType) {
    return null;
  }
  return { user, opponent: opponent.name, opponentColour: opponent.colour, gameType };
}

function getGameType(setup) {
  if (!setup || setup.querySelector(".variant-link")) {
    return undefined;
  }

  const ownText = Array.from(setup.childNodes)
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent)
    .join(" ");
  const [, limit, increment] = ownText.match(CLOCK_PATTERN) ?? [];
  if (!limit) {
    return undefined;
  }

  const limitSeconds = (MINUTES_BY_FRACTION[limit] ?? Number(limit)) * 60;
  const estimatedSeconds = limitSeconds + Number(increment) * MOVES_IN_A_TYPICAL_GAME;
  return GAME_TYPES_BY_MAX_SECONDS.find(([maxSeconds]) => estimatedSeconds <= maxSeconds)[1];
}
