import { speedOf } from "@insights/clocks.js";
import { isMine } from "@insights/game.js";
import { goalOf, placeOf } from "@/library/play-out.js";
import { gameKeyOf } from "@/storage/saved.js";

export const PARTS = ["opening", "middlegame", "endgame"];
const PIECES_AFTER_OPENING = 10;
const PIECES_IN_ENDGAME = 6;
const FEWEST_ON_BACK_RANK = 4;
const BIG_MISTAKE = 20;
export const STILL_IN_IT = 45;
const WINNING = 70;
const DECIDED = 3;
const MOST_COUNTED = 25;
export const FEWEST_GAMES = 20;
const CLEAR_GAP = 200;
const ROUNDED_TO = 50;
const DIFFERENCE_ROUNDED_TO = 25;
const MOST_CANDIDATES = 8;
const USUAL_LEVEL = 1250;
const LOWEST_RATING = { chesscom: 100, lichess: 400 };
const USUAL = {
  opening: { start: -5.05, open: 27.2, openSquared: -19.9, gift: 8.5, per100: -0.131, varies: 276, luck: 1100 },
  middlegame: { start: -2.28, open: 15.5, openSquared: -8.75, gift: 7.05, per100: -0.151, varies: 75, luck: 1400 },
  endgame: { start: -1.57, open: 10.5, openSquared: -5.0, gift: 7.3, per100: -0.093, varies: 208, luck: 2090 },
};

const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length;
const rounded = (value) => Math.round(value / ROUNDED_TO) * ROUNDED_TO;

function usualLoss({ start, open, openSquared, gift, per100 }, { before, given }, rating) {
  const openness = (before * (100 - before)) / 2500;
  const givenShare = Math.max(0, Math.min(1, given / MOST_COUNTED));
  const level = (per100 * (rating - USUAL_LEVEL)) / 100;
  return start + open * openness + openSquared * openness ** 2 + gift * givenShare + level;
}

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
    const given = ply > 0 ? before - chances[ply - 1] : 0;
    return [{ game, ply, chances, part: partAt(game, ply), before, after, given, loss: Math.max(0, before - after) }];
  });
}

const kindOf = ({ site, timeControl }) => `${site}-${speedOf(site, timeControl)}`;

const isRated = ({ rated, timeControl, players }) => rated && timeControl && players.you.rating;

export function ratingsNow(games) {
  return Array.from(Map.groupBy(games.filter(isRated), kindOf), ([key, [newest, ...others]]) => {
    const [site, speed] = key.split("-");
    return { key, site, speed, rating: newest.players.you.rating, games: [newest, ...others] };
  }).toSorted((a, b) => b.games.length - a.games.length);
}

export function levelIn(game, ratings) {
  return ratings.find(({ key }) => key === kindOf(game))?.rating ?? game.players.you.rating ?? USUAL_LEVEL;
}

export const findRated = (games, storyOf) => games.filter((game) => isRated(game) && storyOf(game));

export function findKinds(games, storyOf) {
  const told = findRated(games, storyOf);
  const kinds = ratingsNow(told);
  if (told.length < FEWEST_GAMES) return [];
  const large = kinds.filter((kind) => kind.games.length >= FEWEST_GAMES);
  return kinds.length === 1 ? kinds : [{ ...kinds[0], key: "all", games: told }, ...large];
}

const tell = (games, storyOf) => games.map((game) => ({ game, story: storyOf(game) }));
const movesIn = (told) => told.flatMap(({ game, story }) => movesOf(game, story));

export function findCandidates(games, storyOf) {
  const told = tell(games, storyOf);
  const moves = Map.groupBy(movesIn(told), ({ part }) => part);
  return PARTS.map((part) => ({ part, candidates: findPositions(moves.get(part) ?? [], told) }));
}

export function findParts({ games, site, rating }, storyOf) {
  const told = tell(games, storyOf);
  const moves = movesIn(told);
  const measured = PARTS.map((part) => measure(part, moves, rating));
  const weights = measured.map(({ spread }) => 1 / spread);
  const overall =
    measured.reduce((sum, { points }, i) => sum + points * weights[i], 0) / weights.reduce((sum, one) => sum + one, 0);
  const parts = measured.map(({ part, points, spread, all }) => {
    const exact = ((points - overall) * USUAL[part].varies ** 2) / spread;
    const shown = Math.max(LOWEST_RATING[site], rounded(rating + exact));
    return {
      part,
      exact,
      difference: Math.round((shown - rating) / DIFFERENCE_ROUNDED_TO) * DIFFERENCE_ROUNDED_TO,
      rating: shown,
      candidates: findPositions(all, told),
      ...FACTS[part](told),
    };
  });
  const byStrength = parts.toSorted((a, b) => a.exact - b.exact);
  const [lowest, middle, highest] = byStrength;
  const isClear = highest.exact - lowest.exact >= CLEAR_GAP;
  const isWeakest = isClear && lowest.difference < 0 && lowest.rating < middle.rating;
  const isStrongest = isClear && highest.difference > 0 && highest.rating > middle.rating;
  return {
    parts,
    count: told.length,
    lowest: lowest.part,
    weakest: isWeakest ? lowest.part : null,
    strongest: isStrongest ? highest.part : null,
  };
}

function measure(part, moves, rating) {
  const usual = USUAL[part];
  const all = moves.filter((move) => move.part === part);
  const open = all.filter(({ before }) => before > DECIDED && before < 100 - DECIDED);
  const reached = new Set(open.map(({ game }) => game)).size;
  const excess = open.map(
    (move) => Math.min(MOST_COUNTED, move.loss) - usualLoss(usual, move, move.game.players.you.rating ?? rating),
  );
  return {
    part,
    all,
    points: reached > 0 ? (100 * mean(excess)) / usual.per100 : 0,
    spread: usual.varies ** 2 + usual.luck ** 2 / Math.max(reached, 0.001),
  };
}

function countTimes({ game, ply }, told) {
  const place = placeOf(game.positions[ply]);
  return told.filter((other) => other.game.positions.some((fen) => placeOf(fen) === place)).length;
}

export const positionKeyOf = ({ game, ply }) => `${gameKeyOf(game)}/${ply}`;
export const costOf = ({ loss, times }) => loss * times;
const toPosition = (move) => ({ ...move, key: positionKeyOf(move), goal: goalOf(move) });

function findPositions(moves, told) {
  const worst = moves
    .filter(({ game, loss, before }) => game.result !== "won" && loss >= BIG_MISTAKE && before >= STILL_IN_IT)
    .map((move) => ({ ...move, times: countTimes(move, told) }))
    .toSorted((a, b) => costOf(b) - costOf(a));
  const games = new Set();
  return worst
    .filter(({ game }) => !games.has(game) && games.add(game))
    .slice(0, MOST_CANDIDATES)
    .map(toPosition);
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
  middlegame: (told) => countAhead(told, "middlegame", ({ story, end }) => story.chances[end] >= WINNING),
  endgame: (told) => countAhead(told, "endgame", ({ game }) => game.result === "won"),
};

function countAhead(told, part, isKept) {
  const ahead = told
    .map(({ game, story }) => {
      const starts = startsOf(game);
      const end = part === "middlegame" ? Math.min(starts.endgame, story.chances.length - 1) : story.chances.length - 1;
      return { game, story, start: starts[part], end };
    })
    .filter(
      ({ story, start, end }) => start < end && story.chances.slice(start, end).some((chance) => chance >= WINNING),
    );
  return { ahead: ahead.length, kept: ahead.filter(isKept).length };
}

export function findPosition(games, storyOf, key) {
  const game = games.find((other) => key?.startsWith(`${gameKeyOf(other)}/`) && storyOf(other));
  const move = game && movesOf(game, storyOf(game)).find(({ ply }) => key.endsWith(`/${ply}`));
  return move ? toPosition(move) : null;
}
