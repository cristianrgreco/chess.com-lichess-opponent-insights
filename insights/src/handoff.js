import { createGame } from "./game.js";

const FILES = "abcdefgh";
export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const PROMOTION = ".";
const CLOCK_SEPARATOR = ".";
const NEVER = "no";
const TENTHS = 10;
const MS_IN_A_SECOND = 1000;
const BASE = 36;
const MOVE = /([\w-])([\w-])(?:\.([nbrq]))?/g;

const toTenths = (seconds) => Math.round(seconds * TENTHS).toString(BASE);
const fromTenths = (text) => parseInt(text, BASE) / TENTHS;
const encodeSquare = (square) => ALPHABET[FILES.indexOf(square[0]) + (Number(square[1]) - 1) * 8];
const decodeSquare = (letter) => {
  const index = ALPHABET.indexOf(letter);
  return `${FILES[index % 8]}${Math.floor(index / 8) + 1}`;
};
export const encodeMove = (uci) =>
  encodeSquare(uci.slice(0, 2)) + encodeSquare(uci.slice(2, 4)) + (uci[4] ? PROMOTION + uci[4] : "");
export const decodeMoves = (text) =>
  Array.from(text.matchAll(MOVE), ([, from, to, promotion = ""]) => decodeSquare(from) + decodeSquare(to) + promotion);

export function encodeGame({
  site,
  side,
  result,
  ending,
  speed,
  playedAt,
  players,
  timeControl,
  mayBerserk,
  finalClock,
  moves,
}) {
  const clocks = moves.map(({ clock }) => clock);
  const hasClocks = clocks.every((clock) => clock !== null);
  return new URLSearchParams({
    side,
    result,
    ending,
    ...(speed === "daily" && { speed }),
    ...(playedAt && { ended: Math.round(playedAt / MS_IN_A_SECOND).toString(BASE) }),
    you: players.you.name ?? "",
    them: players.opponent.name ?? "",
    ratings: [players.you.rating, players.opponent.rating].map((rating) => rating ?? "").join("-"),
    moves: moves.map(({ uci }) => encodeMove(uci)).join(""),
    ...(timeControl && { time: `${timeControl.initial}+${timeControl.increment}` }),
    ...(site === "lichess" && mayBerserk === false && { berserk: NEVER }),
    ...(finalClock !== null && { last: toTenths(finalClock) }),
    ...(hasClocks && {
      clocks: clocks.map(toTenths).join(CLOCK_SEPARATOR),
    }),
  }).toString();
}

export function decodeGame({ site, id, hash }) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const text = (name) => params.get(name) ?? "";
  if (!text("moves") || !["white", "black"].includes(text("side"))) return null;

  const [yourRating, theirRating] = text("ratings")
    .split("-")
    .map((rating) => Number(rating) || null);
  const [, initial, increment] = text("time").match(/^(\d+)\+([\d.]+)$/) ?? [];
  return createGame({
    site,
    id,
    side: text("side"),
    result: text("result"),
    ending: text("ending"),
    speed: text("speed") || null,
    ...(text("ended") && { playedAt: parseInt(text("ended"), BASE) * MS_IN_A_SECOND }),
    players: {
      you: { name: text("you") || null, rating: yourRating },
      opponent: { name: text("them") || null, rating: theirRating ?? null },
    },
    timeControl: initial ? { initial: Number(initial), increment: Number(increment) } : null,
    ...(text("berserk") === NEVER && { mayBerserk: false }),
    moves: decodeMoves(text("moves")),
    finalClock: text("last") ? fromTenths(text("last")) : null,
    clocks: text("clocks") ? text("clocks").split(CLOCK_SEPARATOR).map(fromTenths) : [],
  });
}
