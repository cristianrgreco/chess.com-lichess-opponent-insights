import { createGame } from "../src/game.js";
import { findSpotted } from "../src/spotted.js";

const READ = 10;
const DEEP = 20;
const GAME = createGame({
  site: "lichess",
  side: "white",
  result: "won",
  ending: "resignation",
  moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3", "Bc5", "O-O", "d6", "Bg5", "h6", "Bh4", "g5", "Bg3", "Bg4"],
});
const MET = GAME.moves.findIndex(({ san }) => san === "Bg3");
const LEVEL = GAME.positions.map(() => 50);
const scoreFor = (chance) => ({ cp: -Math.log(chance / (100 - chance)) / 0.00368208, mate: null });
const TAKES_THE_BISHOP = { ...scoreFor(15), pv: ["g5h4"] };
const NOTHING = { ...scoreFor(50), pv: ["a7a6"] };

async function find({ chances = LEVEL, threats = {}, slipping = 0.5 } = {}) {
  const asked = [];
  const spotted = await findSpotted(GAME, {
    chances,
    nodesToThreaten: [READ, DEEP],
    async findThreat(fen, nodes) {
      const ply = GAME.positions.indexOf(fen);
      return ply === MET ? { [READ]: TAKES_THE_BISHOP, [DEEP]: TAKES_THE_BISHOP, ...threats }[nodes] : NOTHING;
    },
    async findShareSlipping(ply, drop) {
      asked.push([ply, drop]);
      return slipping;
    },
  });
  return { spotted, asked };
}

test("finds a threat that the player met, and that many would have missed", async () => {
  const { spotted, asked } = await find();

  expect(spotted).toEqual([{ ply: MET, threat: "gxh4" }]);
  expect(asked).toEqual([[MET, { before: 50, after: 30 }]]);
});

test("finds a chance that the player took", async () => {
  const gift = MET - 2;
  const chances = LEVEL.map((chance, ply) => (ply >= gift ? 80 : chance));

  expect((await find({ chances, threats: { [READ]: NOTHING } })).spotted).toEqual([{ ply: gift }]);
});

test.each([
  ["most players at that level see it too", { slipping: 0.29 }],
  ["a deeper look finds no threat", { threats: { [DEEP]: NOTHING } }],
  ["they were only after a pawn", { threats: { [DEEP]: { ...TAKES_THE_BISHOP, pv: ["f6e4"] } } }],
  ["the answer was a mistake", { chances: LEVEL.map((chance, ply) => (ply > MET ? 30 : chance)) }],
  ["the player was lost anyway", { chances: LEVEL.map(() => 10) }],
])("finds none when %s", async (_, options) => {
  expect((await find(options)).spotted).toEqual([]);
});
