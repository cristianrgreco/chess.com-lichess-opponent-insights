const OPENING_PLIES = 4;
const DECIDED = 3;
const MOST_COUNTED = 25;
const BIG_MISTAKE = 20;
const AS_GOOD = 1;
const DRAWS = 200;
const COMPARED_SPEEDS = ["blitz", "rapid"];
const BANDS = [
  [1000, "under 1000"],
  [1500, "1000 to 1499"],
  [Infinity, "1500 and up"],
];

export async function prepareComparing(load) {
  const [opponent, { partAt }, { speedOf }, { winningChance }] = await Promise.all([
    load("site/src/library/opponent.js"),
    load("site/src/library/parts.js"),
    load("insights/src/clocks.js"),
    load("insights/src/chances.js"),
  ]);

  const { CANDIDATES, chooseMove, luckOf, OPPONENT_NODES } = opponent;

  const isCompared = ({ site, rated, timeControl }) =>
    rated && timeControl && COMPARED_SPEEDS.includes(speedOf(site, timeControl));

  function sampleMoves(games, mostOfAKind) {
    const orderOf = ({ game, ply }) => luckOf(game.site, game.id, ply);
    const moves = findMoves(games).toSorted((a, b) => orderOf(a) - orderOf(b));
    const kinds = Map.groupBy(moves, ({ game, part }) => `${game.site} ${part}`);
    return [...kinds.values()].flatMap((some) => some.slice(0, mostOfAKind));
  }

  function findMoves(games) {
    return games.filter(isCompared).flatMap((game) =>
      game.moves.slice(OPENING_PLIES).flatMap((move, i) => {
        const ply = i + OPENING_PLIES;
        const isYours = (ply % 2 === 0) === (game.side === "white");
        const { rating } = game.players[isYours ? "you" : "opponent"];
        return rating ? [{ game, ply, rating, uci: move.uci, part: partAt(game, ply) }] : [];
      }),
    );
  }

  async function compareMove({ game, ply, rating, uci, part }, engine) {
    const candidates = await engine.rank(game.positions[ply], OPPONENT_NODES, CANDIDATES);
    const chances = candidates.map(winningChance);
    const best = Math.max(...chances);
    if (candidates.length < 2 || best <= DECIDED || best >= 100 - DECIDED) return null;
    const lossOf = (candidate) => best - winningChance(candidate);
    const played = candidates.find(({ pv }) => pv[0] === uci) ?? candidates.at(-1);
    const { site } = game;
    const drawn = Array.from({ length: DRAWS }, (_, i) =>
      chooseMove(candidates, { part, site, rating, luck: (i + 0.5) / DRAWS }),
    );
    return { site, part, rating, player: [lossOf(played)], computer: drawn.map(lossOf) };
  }

  return { sampleMoves, compareMove };
}

export function reportMoves(compared) {
  console.log("\nThe computer's moves (after the slash), against what players of its rating chose:\n");
  const bandOf = ({ rating }) => BANDS.find(([below]) => rating < below)[1];
  const groups = [
    ...Map.groupBy(compared, ({ site, part }) => `${site}, ${part}`),
    ...Map.groupBy(compared, (move) => `${move.site}, ${bandOf(move)}`),
  ].toSorted(([a], [b]) => a.localeCompare(b));
  console.table(Object.fromEntries(groups.map(([name, moves]) => [name, summarise(moves)])));
}

function summarise(moves) {
  const both = (count, unit = "") =>
    ["player", "computer"]
      .map((who) => mean(moves.map((move) => mean(move[who].map(count)))))
      .map((value) => `${value.toFixed(1)}${unit}`)
      .join(" / ");
  const shareWhere = (isCounted) => both((loss) => (isCounted(loss) ? 100 : 0), "%");
  return {
    moves: moves.length,
    "chance lost per move": both((loss) => Math.min(MOST_COUNTED, loss)),
    "big mistakes": shareWhere((loss) => loss >= BIG_MISTAKE),
    "as good as the best": shareWhere((loss) => loss < AS_GOOD),
  };
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
