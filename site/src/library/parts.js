import { speedOf } from "@insights/clocks.js";
import { isMine } from "@insights/game.js";
import { turnOf } from "@/game/moments.js";
import { countPatterns } from "@/library/patterns.js";
import { gameKeyOf } from "@/storage/saved.js";

export const PARTS = ["opening", "middlegame", "endgame"];
const PIECES_AFTER_OPENING = 10;
const PIECES_IN_ENDGAME = 6;
const FEWEST_ON_BACK_RANK = 4;
const BIG_MISTAKE = 20;
const WORTH_REPLAYING = 15;
const STILL_IN_IT = 35;
const WINNING = 70;
const DECIDED = 3;
const FARTHEST = 450;
const FEWEST_GAMES = 20;
const STANDS_OUT = 60;
const MOST_POSITIONS = 4;
const USUAL_LEVEL = 1250;
const USUAL = {
  opening: { slip: 1.43, slipPer100: -0.0511, gifts: 4.72, giftsPer100: -0.53, sureAfter: 10 },
  middlegame: { slip: 1.72, slipPer100: -0.0329, gifts: 8.41, giftsPer100: -0.361, sureAfter: 23 },
  endgame: { slip: 1.34, slipPer100: -0.0223, gifts: 4.87, giftsPer100: -0.0556, sureAfter: 37 },
};

const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length;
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
    return [{ game, ply, part: partAt(game, ply), before, after, loss: Math.max(0, before - after) }];
  });
}

export function ratingsNow(games) {
  const rated = games.filter(({ rated, timeControl, players }) => rated && timeControl && players.you.rating);
  const kinds = Map.groupBy(rated, ({ site, timeControl }) => `${site}-${speedOf(site, timeControl)}`);
  return Array.from(kinds, ([key, [newest, ...others]]) => {
    const [site, speed] = key.split("-");
    return { key, site, speed, rating: newest.players.you.rating, count: others.length + 1 };
  }).toSorted((a, b) => b.count - a.count);
}

export function findParts(games, storyOf, rating) {
  const told = games.map((game) => ({ game, story: storyOf(game) })).filter(({ story }) => story);
  if (told.length < FEWEST_GAMES) return null;
  const moves = told.flatMap(({ game, story }) => movesOf(game, story));
  const parts = PARTS.map((part) => describePart(part, told, moves, rating));
  const weakest = parts.reduce((low, part) => (part.difference < low.difference ? part : low));
  const strongest = parts.reduce((high, part) => (part.difference > high.difference ? part : high));
  const isClear = weakest.difference <= -STANDS_OUT;
  return { parts, count: told.length, weakest: isClear ? weakest.part : null, strongest: strongest.part };
}

function describePart(part, told, moves, rating) {
  const usual = USUAL[part];
  const all = moves.filter((move) => move.part === part);
  const open = all.filter(({ before }) => before > DECIDED && before < 100 - DECIDED);
  const reached = new Set(all.map(({ game }) => game)).size;
  const slip = mean(open.map(({ loss }) => Math.sqrt(loss)));
  const raw = (100 * (slip - atLevel(usual.slip, usual.slipPer100, rating))) / usual.slipPer100;
  const sure = reached / (reached + usual.sureAfter);
  const difference = Math.round(Math.max(-FARTHEST, Math.min(FARTHEST, raw * sure)) / 10) * 10;
  const big = all.filter(({ loss }) => loss >= BIG_MISTAKE).length;
  return {
    part,
    difference,
    rating: Math.round((rating + difference) / 10) * 10,
    range: Math.round(100 + 200 * (1 - sure)),
    mistakeEvery: Math.round(all.length / Math.max(1, big)),
    usualEvery: Math.round(100 / atLevel(usual.gifts, usual.giftsPer100, rating)),
    positions: findPositions(all),
    ...FACTS[part](told, all),
  };
}

function findPositions(moves) {
  const worst = moves
    .filter(({ loss, before }) => loss >= WORTH_REPLAYING && before >= STILL_IN_IT)
    .toSorted((a, b) => b.loss - a.loss);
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
  middlegame(told) {
    const turned = told
      .filter(({ game, story }) => {
        const turn = game.result === "lost" ? turnOf(story) : null;
        return turn && partAt(game, turn.ply) === "middlegame";
      })
      .map(({ story }) => story);
    const [most = null] = countPatterns(turned);
    return { most, turned: turned.length };
  },
  endgame(told) {
    const reached = told.filter(({ game }) => startsOf(game).endgame < game.positions.length - 1);
    const ahead = reached.filter(({ game, story }) =>
      story.chances.slice(startsOf(game).endgame).some((chance) => chance >= WINNING),
    );
    return { ahead: ahead.length, won: ahead.filter(({ game }) => game.result === "won").length };
  },
};

export const isWinning = ({ before }) => before >= WINNING;
export const findPosition = (games, storyOf, key) =>
  games
    .filter((game) => key?.startsWith(`${gameKeyOf(game)}/`) && storyOf(game))
    .flatMap((game) => movesOf(game, storyOf(game)))
    .find((move) => `${gameKeyOf(move.game)}/${move.ply}` === key) ?? null;
