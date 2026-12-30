import { speedOf } from "@insights/clocks.js";
import { isMine } from "@insights/game.js";
import { gameKeyOf } from "@/storage/saved.js";

export const PARTS = ["opening", "middlegame", "endgame"];
const PIECES_AFTER_OPENING = 10;
const PIECES_IN_ENDGAME = 6;
const FEWEST_ON_BACK_RANK = 4;
const BIG_MISTAKE = 20;
const STILL_IN_IT = 45;
const WINNING = 70;
const DECIDED = 3;
const FARTHEST = 450;
export const FEWEST_GAMES = 20;
const CLEAR_GAP = 200;
const ROUNDED_TO = 50;
const MOST_POSITIONS = 4;
const USUAL_LEVEL = 1250;
const USUAL = {
  opening: { slip: 1.43, slipPer100: -0.0511, gifts: 4.72, giftsPer100: -0.53, sureAfter: 10 },
  middlegame: { slip: 1.72, slipPer100: -0.0329, gifts: 8.41, giftsPer100: -0.361, sureAfter: 23 },
  endgame: { slip: 1.34, slipPer100: -0.0223, gifts: 4.87, giftsPer100: -0.0556, sureAfter: 37 },
};

const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length;
const rounded = (value) => Math.round(value / ROUNDED_TO) * ROUNDED_TO;
const atLevel = (usual, per100, rating) => usual + (per100 * (rating - USUAL_LEVEL)) / 100;

function countPieces(fen) {
  const board = fen.split(" ")[0];
  const ranks = board.split("/");
  const inRank = (rank, pieces) => (rank.match(pieces) ?? []).length;
  return {
    pieces: (board.match(/[nbrq]/gi) ?? []).length,
    backRank: Math.min(inRank(ranks[0], /[nbrqk]/g), inRank(ranks[7], /[NBRQK]/g)),
  };
}

const startsKnown = new WeakMap();

function startsOf(game) {
  if (startsKnown.has(game)) return startsKnown.get(game);
  const counts = game.positions.map(countPieces);
  const orEnd = (ply) => (ply === -1 ? counts.length : ply);
  const endgame = orEnd(counts.findIndex(({ pieces }) => pieces <= PIECES_IN_ENDGAME));
  const middlegame = orEnd(
    counts.findIndex(({ pieces, backRank }) => pieces <= PIECES_AFTER_OPENING || backRank < FEWEST_ON_BACK_RANK),
  );
  const starts = { middlegame: Math.min(middlegame, endgame), endgame };
  startsKnown.set(game, starts);
  return starts;
}

export function partAt(game, ply) {
  const { middlegame, endgame } = startsOf(game);
  if (ply >= endgame) return "endgame";
  return ply >= middlegame ? "middlegame" : "opening";
}

function movesOf(game, { chances }) {
  return chances.slice(1).flatMap((after, ply) => {
    if (!isMine(game, ply)) return [];
    const before = chances[ply];
    return [{ game, ply, chances, part: partAt(game, ply), before, after, loss: Math.max(0, before - after) }];
  });
}

const kindOf = ({ site, timeControl }) => `${site}-${speedOf(site, timeControl)}`;

export function ratingsNow(games) {
  const rated = games.filter(({ rated, timeControl, players }) => rated && timeControl && players.you.rating);
  return Array.from(Map.groupBy(rated, kindOf), ([key, [newest, ...others]]) => {
    const [site, speed] = key.split("-");
    return { key, site, speed, rating: newest.players.you.rating, games: [newest, ...others] };
  }).toSorted((a, b) => b.games.length - a.games.length);
}

export function levelIn(game, ratings) {
  return ratings.find(({ key }) => key === kindOf(game))?.rating ?? game.players.you.rating;
}

export function findKinds(games, storyOf) {
  const told = games.filter((game) => game.timeControl && storyOf(game));
  const kinds = ratingsNow(told);
  if (told.length < FEWEST_GAMES || kinds.length === 0) return [];
  const large = kinds.filter((kind) => kind.games.length >= FEWEST_GAMES);
  return kinds.length === 1 ? kinds : [...large, { ...kinds[0], key: "all", games: told }];
}

export function findParts({ games, rating }, storyOf) {
  const told = games.map((game) => ({ game, story: storyOf(game) }));
  const moves = told.flatMap(({ game, story }) => movesOf(game, story));
  const parts = PARTS.map((part) => describePart(part, told, moves, rating));
  const byStrength = parts.toSorted((a, b) => a.exact - b.exact);
  const [lowest, highest] = [byStrength.at(0), byStrength.at(-1)];
  const isClear = highest.exact - lowest.exact >= CLEAR_GAP;
  return { parts, count: told.length, isClear, lowest: lowest.part, highest: highest.part };
}

function describePart(part, told, moves, rating) {
  const usual = USUAL[part];
  const all = moves.filter((move) => move.part === part);
  const open = all.filter(({ before }) => before > DECIDED && before < 100 - DECIDED);
  const reached = new Set(all.map(({ game }) => game)).size;
  const worse = ({ game, loss }) =>
    Math.sqrt(loss) - atLevel(usual.slip, usual.slipPer100, game.players.you.rating ?? rating);
  const raw = (100 * mean(open.map(worse))) / usual.slipPer100;
  const sure = reached / (reached + usual.sureAfter);
  const exact = Math.max(-FARTHEST, Math.min(FARTHEST, raw * sure));
  const big = all.filter(({ loss }) => loss >= BIG_MISTAKE).length;
  return {
    part,
    exact,
    difference: rounded(rating + exact) - rounded(rating),
    rating: rounded(rating + exact),
    mistakeEvery: Math.round(all.length / Math.max(1, big)),
    usualEvery: Math.round(100 / atLevel(usual.gifts, usual.giftsPer100, rating)),
    positions: findPositions(all, told),
    ...FACTS[part](told, all),
  };
}

const placeOf = (fen) => fen.split(" ").slice(0, 4).join(" ");

function countTimes({ game, ply }, told) {
  const place = placeOf(game.positions[ply]);
  return told.filter((other) => other.game.positions.some((fen) => placeOf(fen) === place)).length;
}

function findPositions(moves, told) {
  const worst = moves
    .filter(({ game, loss, before }) => game.result !== "won" && loss >= BIG_MISTAKE && before >= STILL_IN_IT)
    .map((move) => ({ ...move, times: countTimes(move, told) }))
    .toSorted((a, b) => b.loss * b.times - a.loss * a.times);
  const games = new Set();
  return worst
    .filter(({ game }) => !games.has(game) && games.add(game))
    .slice(0, MOST_POSITIONS)
    .map((move) => ({ ...move, key: `${gameKeyOf(move.game)}/${move.ply}` }));
}

const FACTS = {
  opening(told) {
    const chanceAs = (colour) => {
      const after = told
        .filter(({ game }) => game.side === colour)
        .map(({ game, story }) => story.chances[Math.min(startsOf(game).middlegame, story.chances.length - 1)]);
      return after.length > 0 ? Math.round(mean(after)) : null;
    };
    return { white: chanceAs("white"), black: chanceAs("black") };
  },
  middlegame: () => ({}),
  endgame(told) {
    const reached = told.filter(({ game }) => startsOf(game).endgame < game.positions.length - 1);
    const ahead = reached.filter(({ game, story }) =>
      story.chances.slice(startsOf(game).endgame).some((chance) => chance >= WINNING),
    );
    return { ahead: ahead.length, won: ahead.filter(({ game }) => game.result === "won").length };
  },
};

export const countRead = (games, storyOf) => games.filter(storyOf).length;

export function findPosition(games, storyOf, key) {
  const game = games.find((other) => key?.startsWith(`${gameKeyOf(other)}/`) && storyOf(other));
  const move = game && movesOf(game, storyOf(game)).find(({ ply }) => key.endsWith(`/${ply}`));
  return move ? { ...move, key } : null;
}
