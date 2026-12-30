import { findKinds, findParts, findPosition, levelIn, partAt, ratingsNow } from "@/library/parts.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";

const NEWEST = 1_797_000_000_000;
const BLITZ = { initial: 180, increment: 0 };
const RAPID = { initial: 600, increment: 0 };

let recorded;
beforeAll(async () => {
  const ids = readableGames().map(({ id }) => id);
  recorded = await Promise.all(ids.slice(0, 30).map((id) => analyseRecorded(id, { onlyTheStory: true })));
});

function playerWith(count, change = () => ({})) {
  const told = recorded.slice(0, count).map(({ game, analysis }, i) => {
    const own = change(game, i);
    const players = { you: { name: "Somebody", rating: 1400 }, opponent: { name: "rookie", rating: 1400 } };
    return { game: { ...game, rated: true, timeControl: BLITZ, players, playedAt: NEWEST - i, ...own }, analysis };
  });
  const stories = new Map(told.map(({ game, analysis }) => [game, analysis]));
  return { games: told.map(({ game }) => game), storyOf: (game) => stories.get(game) };
}

const partsOf = ({ games, storyOf }) => findParts(findKinds(games, storyOf)[0], storyOf);

function losingMore(player, part, extra) {
  const storyOf = (game) => {
    const { chances, ...story } = player.storyOf(game);
    const isMine = (ply) => (ply % 2 === 0) === (game.side === "white");
    const worse = chances.map((chance, i) =>
      i > 0 && isMine(i - 1) && partAt(game, i - 1) === part ? Math.max(0, chance - extra) : chance,
    );
    return { ...story, chances: worse };
  };
  return { ...player, storyOf };
}

test("splits a game where the pieces are off, or have left the back rank", () => {
  const { game } = recorded.find(
    ({ game: { positions } }) => partAt({ positions }, positions.length - 1) === "endgame",
  );
  const parts = game.positions.map((_, ply) => partAt(game, ply));

  expect(parts.filter((part, i) => part !== parts[i - 1])).toEqual(["opening", "middlegame", "endgame"]);
});

describe("the kinds of game", () => {
  test("need twenty games", () => {
    const { games, storyOf } = playerWith(19);
    expect(findKinds(games, storyOf)).toEqual([]);
  });

  test("start with all games, and add each type with twenty of its own", () => {
    const { games, storyOf } = playerWith(30, (_, i) => ({ timeControl: i < 22 ? BLITZ : RAPID }));

    const kinds = findKinds(games, storyOf);

    expect(kinds.map(({ key, games: { length } }) => [key, length])).toEqual([
      ["all", 30],
      ["chesscom-blitz", 22],
    ]);
  });

  test("have no menu when all games are of one type", () => {
    const { games, storyOf } = playerWith(20, () => ({ site: "chesscom" }));
    expect(findKinds(games, storyOf).map(({ key }) => key)).toEqual(["chesscom-blitz"]);
  });

  test("leave out games by post, which have no clock", () => {
    const { games, storyOf } = playerWith(30, (_, i) => ({ timeControl: i < 12 ? null : BLITZ }));
    expect(findKinds(games, storyOf)).toEqual([]);
  });
});

test("takes the newest rating of the game's own type", () => {
  const rated = (rating) => ({ you: { name: "Somebody", rating }, opponent: { name: "rookie", rating: 1400 } });
  const { games } = playerWith(3, (_, i) => ({
    site: "chesscom",
    timeControl: i === 1 ? RAPID : BLITZ,
    players: rated([1420, 1600, 1380][i]),
  }));
  const ratings = ratingsNow(games);

  expect(games.map((game) => levelIn(game, ratings))).toEqual([1420, 1600, 1420]);
  expect(levelIn({ ...games[0], site: "lichess", players: rated(null) }, ratings)).toEqual(1250);
});

describe("the rating of each part", () => {
  test("is compared with the player's own play, so that playing worse everywhere changes little", () => {
    const player = playerWith(30);
    const before = partsOf(player);
    const everywhere = ["opening", "middlegame", "endgame"].reduce((worse, part) => losingMore(worse, part, 2), player);
    const after = partsOf(everywhere);

    for (const [i, { exact }] of after.parts.entries())
      expect(Math.abs(exact - before.parts[i].exact)).toBeLessThan(75);
  });

  test("falls for the part that costs more than usual, and names it", () => {
    const player = playerWith(30);
    const worse = partsOf(losingMore(player, "opening", 6));

    expect(worse.lowest).toEqual("opening");
    expect(worse.isClear).toBe(true);
    expect(worse.parts[0].rating).toBeLessThan(partsOf(player).parts[0].rating);
    expect(worse.parts[0].rating).toBeLessThan(1400);
  });

  test("agrees with the difference beside it", () => {
    for (const { rating, difference } of partsOf(playerWith(30)).parts) expect(rating - difference).toEqual(1400);
  });

  test("is the player's own when they never reached that part", () => {
    const { games, storyOf } = playerWith(30);
    const short = (game) => ({ ...game, positions: game.positions.slice(0, 12), moves: game.moves.slice(0, 11) });
    const stories = new Map(games.map((game) => [short(game), storyOf(game)]));
    const cut = [...stories.keys()];
    const found = partsOf({
      games: cut,
      storyOf: (game) => stories.get(game) && { ...stories.get(game), chances: stories.get(game).chances.slice(0, 12) },
    });

    expect(found.parts[2]).toMatchObject({ rating: 1400, difference: 0, candidates: [], ahead: 0 });
  });
});

describe("the positions to play out", () => {
  test("are big mistakes that turned a game that wasn't won, each from another game", () => {
    const { parts } = partsOf(playerWith(30));
    const candidates = parts.flatMap((part) => part.candidates);

    expect(candidates.length).toBeGreaterThan(5);
    for (const part of parts) {
      expect(new Set(part.candidates.map(({ game }) => game)).size).toEqual(part.candidates.length);
    }
    for (const { game, before, loss } of candidates) {
      expect(game.result).not.toEqual("won");
      expect(before).toBeGreaterThanOrEqual(45);
      expect(loss).toBeGreaterThanOrEqual(20);
    }
  });

  test("start with the one that the player has had most often", () => {
    const player = playerWith(30);
    const ofOpening = (more) => partsOf(more).parts[0].candidates;
    const last = ofOpening(player).at(-1);
    const again = Array.from({ length: 4 }, (_, i) => ({ ...last.game, id: `again${i}` }));
    const storyOf = (game) => player.storyOf(again.includes(game) ? last.game : game);

    const [first] = ofOpening({ games: [...player.games, ...again], storyOf });

    expect(last.times).toEqual(1);
    expect(first).toMatchObject({ ply: last.ply, times: 5 });
  });

  test("can be found again from their key", () => {
    const player = playerWith(30);
    const [position] = partsOf(player).parts[0].candidates;

    expect(findPosition(player.games, player.storyOf, position.key)).toMatchObject({
      key: position.key,
      ply: position.ply,
      goal: position.goal,
    });
    expect(findPosition(player.games, player.storyOf, "chesscom/nothing/white/3")).toBeNull();
    expect(findPosition(player.games, player.storyOf, null)).toBeNull();
  });
});
