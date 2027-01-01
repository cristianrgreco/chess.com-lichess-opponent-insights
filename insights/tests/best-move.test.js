import { findBestMove } from "../src/best-move.js";

const MOVES = ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "f3g5", "f6e4", "c4f7", "e8e7", "g5e4"];
const GAME = {
  result: "won",
  colour: "w",
  moves: MOVES.map((uci) => ({ uci })),
};
const STORY = { kind: "punishedMistake", headline: { kind: "inControl" } };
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
    explain: async (ply) => reasons[ply] ?? { kind: "pieceLeft", replyUci: MOVES[ply + 1] },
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
  ["the player was losing again later", { story: { ...STORY, kind: "comeback" }, chances: [...ONE_GIFT, 15, 60] }],
  ["nothing was given away", { chances: ONE_GIFT.map(() => 60) }],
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
