import { findBestMove } from "../src/best-move.js";
import { createGame } from "../src/game.js";

const wonGame = (moves, side = "white") =>
  createGame({ site: "lichess", side, result: "won", ending: "resignation", moves });
const GAME = wonGame(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "Nxe4", "Bxf7+", "Ke7", "Nxe4"]);
const STORY = { kind: "punishedMistake", headline: { kind: "inControl" } };
const giftAt = (gift) => Array.from({ length: 12 }, (_, ply) => (ply > gift ? 90 : 50));
const ONE_GIFT = [50, 52, 50, 50, 50, 50, 50, 50, 90, 89, 92, 92];
const TWO_GIFTS = [50, 52, 50, 50, 50, 50, 72, 71, 95, 94, 96, 96];

async function find({ game = GAME, story = STORY, chances = ONE_GIFT, others = {}, reasons = {} }) {
  const asked = [];
  const best = await findBestMove(game, {
    story,
    chancesNow: () => chances,
    async findOther(ply) {
      asked.push(ply);
      return others[ply] ?? 55;
    },
    explain: async (ply) => reasons[ply] ?? { kind: "pieceLeft", replyUci: game.moves[ply + 1].uci },
  });
  return { best, asked };
}

test("finds the chance that only one move took", async () => {
  expect(await find({})).toEqual({ best: { ply: 7, other: 55 }, asked: [8] });
});

test("takes the biggest chance first, and the next one if any move would have done there", async () => {
  const chances = TWO_GIFTS;

  expect((await find({ chances })).best).toEqual({ ply: 7, other: 55 });
  expect((await find({ chances, others: { 8: 90 } })).best).toEqual({ ply: 5, other: 55 });
});

test.each([
  ["the game wasn't won", { game: { ...GAME, result: "drew" } }],
  ["the headline is about how it ended", { story: { ...STORY, headline: { kind: "theyGaveUp" } } }],
  ["the chance wasn't taken", { chances: [50, 52, 50, 50, 50, 50, 50, 50, 90, 70, 72, 72] }],
  ["the player gave it back later", { chances: [...ONE_GIFT, 48, 90] }],
  ["the player was losing again later", { chances: [...giftAt(7).map((c) => (c === 50 ? 5 : c)), 15, 90] }],
  ["nothing was given away", { chances: ONE_GIFT.map(() => 60) }],
  ["a piece could be had for free", { chances: giftAt(9) }],
  ["it took back", { game: wonGame(["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5"], "black"), chances: giftAt(2) }],
  ["there was hardly another move", { game: wonGame(["e4", "e5", "f4", "Qh4+", "g3", "Qe7"]), chances: giftAt(3) }],
])("asks nothing when %s", async (_, options) => {
  expect(await find(options)).toEqual({ best: null, asked: [] });
});

test.each([
  ["another move was nearly as good", { others: { 8: 81 } }],
  ["it wasn't a mistake after all", { reasons: { 7: { kind: "notAMistake" } } }],
  ["Stockfish would have answered with another move", { reasons: { 7: { kind: "pieceLeft", replyUci: "d2d4" } } }],
])("finds none when %s", async (_, options) => {
  expect((await find(options)).best).toBeNull();
});
