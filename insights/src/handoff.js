import { createGame } from "./game.js";
import { ALPHABET, BASE, CLOCK_SEPARATOR, FILES, NEVER, TENTHS } from "./pack-game.js";

export { encodeGame } from "./pack-game.js";

const MOVE = /([\w-])([\w-])(?:\.([nbrq]))?/g;

const fromTenths = (text) => parseInt(text, BASE) / TENTHS;
const decodeSquare = (letter) => {
  const index = ALPHABET.indexOf(letter);
  return `${FILES[index % 8]}${Math.floor(index / 8) + 1}`;
};

export function decodeGame({ site, id, hash }) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const text = (name) => params.get(name) ?? "";
  if (!text("moves") || !["white", "black"].includes(text("side"))) return null;

  const [yourRating, theirRating] = text("ratings")
    .split("-")
    .map((rating) => Number(rating) || null);
  const [, initial, increment] = text("time").match(/^(\d+)\+(\d+)$/) ?? [];
  return createGame({
    site,
    id,
    side: text("side"),
    result: text("result"),
    ending: text("ending"),
    speed: text("speed") || null,
    players: {
      you: { name: text("you") || null, rating: yourRating },
      opponent: { name: text("them") || null, rating: theirRating ?? null },
    },
    timeControl: initial ? { initial: Number(initial), increment: Number(increment) } : null,
    ...(text("berserk") === NEVER && { mayBerserk: false }),
    moves: Array.from(
      text("moves").matchAll(MOVE),
      ([, from, to, promotion = ""]) => decodeSquare(from) + decodeSquare(to) + promotion,
    ),
    finalClock: text("last") ? fromTenths(text("last")) : null,
    clocks: text("clocks") ? text("clocks").split(CLOCK_SEPARATOR).map(fromTenths) : [],
  });
}
