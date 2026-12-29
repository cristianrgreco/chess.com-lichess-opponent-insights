export const FILES = "abcdefgh";
export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const CLOCK_SEPARATOR = ".";
export const NEVER = "no";
export const TENTHS = 10;
export const BASE = 36;
const PROMOTION = ".";

const toTenths = (seconds) => Math.round(seconds * TENTHS).toString(BASE);
const encodeSquare = (square) => ALPHABET[FILES.indexOf(square[0]) + (Number(square[1]) - 1) * 8];
const encodeMove = (uci) =>
  encodeSquare(uci.slice(0, 2)) + encodeSquare(uci.slice(2, 4)) + (uci[4] ? PROMOTION + uci[4] : "");

export function encodeGame({ site, side, result, ending, speed, players, timeControl, mayBerserk, finalClock, moves }) {
  const clocks = moves.map(({ clock }) => clock);
  const hasClocks = clocks.every((clock) => clock !== null);
  return new URLSearchParams({
    side,
    result,
    ending,
    ...(speed === "daily" && { speed }),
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
