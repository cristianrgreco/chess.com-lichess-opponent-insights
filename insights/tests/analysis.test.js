import { Chess } from "chess.js";
import { analyseGame, explainTry, NODES } from "../src/analysis.js";
import { toUci } from "../src/board.js";
import { winningChance } from "../src/chances.js";
import { createGame } from "../src/game.js";
import { countPositions } from "../src/progress.js";
import { readAnswers } from "./support/games.js";
import { analyseRecorded, readableGames, recordedEngine, recordedGame } from "./support/recorded-analysis.js";
import { createRecordedEngine } from "./support/recorded-engine.js";
import { checkReason } from "./support/truth.js";

const STEPS = ["check", "explain", "dig"];
const ANSWERS = readAnswers();

function createReportingEngine(game) {
  const recorded = createRecordedEngine(game, ANSWERS[game.id]);
  return {
    evaluate(fen, nodes, onLooked = () => {}) {
      for (const share of [0.001, 0.25, 0.75, 1.1]) onLooked(nodes * share);
      return recorded.evaluate(fen, nodes);
    },
  };
}

async function followAnalysis(game) {
  const updates = [];
  await analyseGame(game, createReportingEngine(game), { onUpdate: (update) => updates.push(update) });
  const told = updates.findIndex(({ phase }) => phase !== "reading");
  return { steps: updates.slice(0, told).filter(({ step }) => step), later: updates.slice(told) };
}

const GAMES = readableGames().slice(0, 25);
const total = (numbers) => numbers.reduce((sum, number) => sum + number, 0);
const isSorted = (numbers) => numbers.every((number, i) => i === 0 || number >= numbers[i - 1]);

test("only ever moves forward after the first read, and isn't done before the story", async () => {
  const seen = new Set();
  for (const game of GAMES) {
    const { steps, later } = await followAnalysis(game);
    const done = steps.map((step) => step.done);
    steps.forEach(({ step }) => seen.add(step));

    expect(isSorted(done)).toBe(true);
    expect(isSorted(steps.map(({ movesAhead }) => movesAhead))).toBe(true);
    expect(done.every((share) => share >= 0 && share < 1)).toBe(true);
    for (const { chances, read, total } of steps)
      expect([chances.length, read, total]).toEqual(Array(3).fill(game.positions.length));
    expect(later.filter(({ step }) => step)).toEqual([]);
  }
  expect([...seen].toSorted()).toEqual(STEPS.toSorted());
});

test("gets most of the way before the story in most games, so that it doesn't seem to end halfway", async () => {
  const ends = [];
  for (const game of GAMES) {
    const { steps } = await followAnalysis(game);
    ends.push(steps.at(-1)?.done ?? 0);
  }

  expect(ends.filter((done) => done > 0.7).length / ends.length).toBeGreaterThan(0.8);
});

test("counts every position the engine has looked at, and only ever goes up", async () => {
  for (const game of GAMES) {
    const updates = [];
    const engine = createReportingEngine(game);
    const asked = [];
    const counting = {
      evaluate(fen, nodes, onLooked) {
        asked.push(nodes);
        return engine.evaluate(fen, nodes, onLooked);
      },
    };
    await analyseGame(game, counting, { onUpdate: (update) => updates.push({ ...update, asked: total(asked) }) });
    const reading = updates.filter(({ phase }) => phase === "reading");

    expect(isSorted(reading.map(({ looked }) => looked))).toBe(true);
    expect(reading.every(({ looked, asked: most }) => looked > 0 && looked <= most)).toBe(true);
    expect(reading.at(-1).looked).toBeGreaterThan(game.positions.length * NODES.read);
  }
});

test("counts what the engine reports, and all it was asked for when it reports nothing", async () => {
  const answer = { cp: 0, mate: null, pv: [] };
  const endingEarly = countPositions({
    async evaluate(fen, nodes, onLooked) {
      [300, 200, 900].forEach(onLooked);
      return answer;
    },
  });
  const silent = countPositions({ evaluate: async () => answer });

  expect(await endingEarly.evaluate("fen", 10_000)).toEqual(answer);
  await silent.evaluate("fen", 10_000);

  expect([endingEarly.looked(), silent.looked()]).toEqual([900, 10_000]);
});

test("says which moves it's checking, and which it has finished with", async () => {
  let mostChecked = 0;
  for (const game of GAMES) {
    const { steps } = await followAnalysis(game);

    for (const { checking, checked } of steps) {
      const plies = [...checked, ...checking];
      expect(checking.length).toBeGreaterThan(0);
      expect(new Set(plies).size).toEqual(plies.length);
      expect(plies.every((ply) => ply in game.moves)).toBe(true);
      mostChecked = Math.max(mostChecked, checked.length);
    }
  }
  expect(mostChecked).toBeGreaterThan(0);
});

test("explains the move that the story ends up on, even when each deeper search changed it", async () => {
  const [{ positions, moves, ...rest }] = GAMES.filter(({ moves }) => moves.length >= 40);
  const game = { ...rest, positions, moves, result: "lost", ending: "resignation" };
  const slips = moves.filter(({ mine, ply }) => mine && ply >= 4).map(({ ply }) => ply);
  const seven = slips.filter((_, i) => i % 2 === 0).slice(0, 7);
  const follows = (some, ply) => some.includes(ply - 1);
  const quickChance = (ply) => (follows(seven, ply) ? 38 : ply > seven.at(-1) + 1 ? 15 : 56);
  const chanceAt = (ply, nodes) => (nodes >= NODES.reason && follows(seven.slice(1), ply) ? 47 : quickChance(ply));
  const engine = {
    async evaluate(fen, nodes) {
      const [move] = new Chess(fen).moves({ verbose: true });
      const ply = positions.indexOf(fen);
      const chance = ply < 0 ? 50 : chanceAt(ply, nodes);
      const ofMover = fen.split(" ")[1] === game.colour ? chance : 100 - chance;
      return { cp: Math.log(ofMover / (100 - ofMover)) / 0.00368208, mate: null, pv: [toUci(move)] };
    },
  };

  const { story, moments } = await analyseGame(game, engine);

  expect(story.turn).not.toBeNull();
  expect(moments.filter(({ isTurn }) => isTurn).map(({ ply }) => ply)).toEqual([story.turn]);
});

const createDecidingEngine = ({ positions, colour }, chanceAt) => ({
  asked: [],
  async evaluate(fen, nodes) {
    const ply = positions.indexOf(fen);
    this.asked.push([ply, nodes]);
    const chance = ply < 0 ? 50 : chanceAt(ply, nodes);
    const ofMover = fen.split(" ")[1] === colour ? chance : 100 - chance;
    const [move] = new Chess(fen).moves({ verbose: true });
    return { cp: Math.log(ofMover / (100 - ofMover)) / 0.00368208, mate: null, pv: move ? [toUci(move)] : [] };
  },
});

describe("the chances when the game ended", () => {
  const [played] = GAMES.filter(({ moves }) => moves.length >= 40);
  const game = { ...played, result: "lost", ending: "time" };
  const last = game.positions.length - 1;
  const chancesAfter = async (chanceAt) => {
    const engine = createDecidingEngine(game, (ply, nodes) => chanceAt(ply === last ? nodes : NODES.read));
    const { chances } = await analyseGame(game, engine);
    return {
      end: Math.round(chances.at(-1)),
      deepest: Math.max(...engine.asked.filter(([ply]) => ply === last).flat()),
    };
  };

  test("are looked at for longest while they're unclear", async () => {
    const unclear = (nodes) => (nodes >= NODES.settle ? 95 : 60);

    expect(await chancesAfter(unclear)).toEqual({ end: 95, deepest: NODES.settle });
  });

  test("aren't looked at for longer when the game is too short to explain", async () => {
    const short = { ...game, positions: game.positions.slice(0, 9), moves: game.moves.slice(0, 8) };
    const engine = createDecidingEngine(short, () => 60);
    await analyseGame(short, engine);

    expect(Math.max(...engine.asked.map(([, nodes]) => nodes))).toBe(NODES.recheck);
  });

  test("move the bar on while they're looked at", async () => {
    const steps = [];
    const answers = createDecidingEngine(game, () => 60);
    const engine = {
      evaluate(fen, nodes, onLooked = () => {}) {
        for (const share of [0.25, 0.5, 0.75]) onLooked(nodes * share);
        return answers.evaluate(fen, nodes);
      },
    };
    await analyseGame(game, engine, { onUpdate: (update) => steps.push(update) });
    const settling = steps.filter(({ step, checking }) => step === "check" && checking[0] === last - 1);

    expect(new Set(settling.map(({ done }) => done)).size).toBeGreaterThan(3);
  });

  test("don't go back to what a quicker look said, when the last move is explained too", async () => {
    const line = "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 Nxe5".split(" ");
    const lost = createGame({ moves: line, site: "chesscom", side: "white", result: "lost", ending: "resignation" });
    const slip = line.length - 1;
    const chanceAt = (nodes) => (nodes >= NODES.settle ? 26 : nodes >= NODES.reason ? 30 : 32);
    const lines = new Map([
      [lost.positions[slip], "h2h3 h7h6 a2a3 a7a6 b2b3"],
      [lost.positions[slip + 1], "d6e5 h2h3 h7h6 a2a3 a7a6"],
    ]);
    const answers = createDecidingEngine(lost, (ply, nodes) => (ply <= slip ? 55 : chanceAt(nodes)));
    const engine = {
      async evaluate(fen, nodes) {
        const answer = await answers.evaluate(fen, nodes);
        return lines.has(fen) ? { ...answer, pv: lines.get(fen).split(" ") } : answer;
      },
    };
    const { chances, moments } = await analyseGame(lost, engine);

    expect(moments).toMatchObject([{ ply: slip, reason: { kind: "pieceMovedIntoDanger" } }]);
    expect(Math.round(chances.at(-1))).toBe(26);
  });

  test("are only checked once when they're clear", async () => {
    expect(await chancesAfter(() => 90)).toEqual({ end: 90, deepest: NODES.recheck });
  });
});

describe("a move tried on the board", () => {
  const FOOLS_MATE = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2";
  const swingOf = ({ before, after }) => after - before;

  function tryPlayed(game, ply) {
    const { uci, san } = game.moves[ply];
    const move = { uci, san, fen: game.positions[ply + 1] };
    return explainTry(recordedEngine(game), { fen: game.positions[ply], move, mine: game.moves[ply].mine });
  }

  function tryMove(fen, san, mine) {
    const next = new Chess(fen);
    const uci = toUci(next.move(san));
    const engine = {
      async evaluate(asked) {
        const [move] = new Chess(asked).moves({ verbose: true });
        return { cp: 0, mate: null, pv: [toUci(move)] };
      },
    };
    return explainTry(engine, { fen, move: { uci, san, fen: next.fen() }, mine });
  }

  test("is explained truthfully, and with the chances of the player rather than of whoever moves", async () => {
    for (const { id } of readableGames()) {
      const { game, analysis } = await analyseRecorded(id);
      for (const { ply, mine, ...known } of analysis.moments) {
        const tried = await tryPlayed(game, ply);

        expect(checkReason(game, { ply, reason: tried.reason }), id).toEqual([]);
        expect(tried.mine).toEqual(mine);
        expect(Math.abs(swingOf(tried) - swingOf(known)), `${id}, ${game.moves[ply].san}`).toBeLessThan(15);
      }
    }
  });

  test("comes with the engine's answer, which can be played from there", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-031");
    for (const { ply } of analysis.moments) {
      const { line } = await tryPlayed(game, ply);
      const chess = new Chess(game.positions[ply + 1]);

      expect(line).not.toEqual([]);
      for (const uci of line) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    }
  });

  test.each([
    ["the player", true, 100],
    ["the opponent", false, 0],
  ])("can mate at once for %s, with nothing to answer", async (_, mine, after) => {
    expect(await tryMove(FOOLS_MATE, "Qh4#", mine)).toMatchObject({ mine, after, line: [] });
  });

  test("says whether the engine would have played it", async () => {
    const [first, second] = new Chess(FOOLS_MATE).moves();

    expect(await tryMove(FOOLS_MATE, first, true)).toMatchObject({ isEnginesChoice: true });
    expect(await tryMove(FOOLS_MATE, second, true)).toMatchObject({ isEnginesChoice: false });
  });

  test("has no reason that a quick look and a longer one disagree on", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-031");
    const { ply } = analysis.moments.find(({ reason }) => reason.kind === "pieceMovedIntoDanger");
    const recorded = recordedEngine(game);
    const fen = game.positions[ply];
    const move = { san: game.moves[ply].san, fen: game.positions[ply + 1] };
    const [quiet] = new Chess(move.fen).moves({ verbose: true }).filter(({ captured }) => !captured);
    const engine = {
      async evaluate(asked, nodes) {
        const answer = await recorded.evaluate(asked, nodes);
        return asked === move.fen && nodes === NODES.recheck ? { ...answer, pv: [toUci(quiet)] } : answer;
      },
    };

    const { reason } = await explainTry(engine, { fen, move, mine: true });

    expect(reason.kind).not.toEqual("pieceMovedIntoDanger");
  });
});

test("compares the best move with every other one, also those that were only looked at quickly", async () => {
  const game = recordedGame("chesscom-028");
  const { analysis } = await analyseRecorded(game.id);
  const ply = analysis.story.best.ply + 1;
  const others = new Chess(game.positions[ply])
    .moves({ verbose: true })
    .filter((move) => toUci(move) !== game.moves[ply].uci);
  const isOther = (fen) => others.some(({ after }) => after === fen);
  const recorded = recordedEngine(game);
  const quick = await Promise.all(others.map(({ after }) => recorded.evaluate(after, NODES.read)));
  const sixth = quick.map((answer) => 100 - winningChance(answer)).toSorted((a, b) => b - a)[5];
  const worseOnceLookedAt = async (fen, nodes) => {
    const answer = await recorded.evaluate(fen, isOther(fen) ? NODES.read : nodes);
    return isOther(fen) && nodes === NODES.reason ? { ...answer, cp: answer.cp + 220 } : answer;
  };

  const { story } = await analyseGame(game, { evaluate: worseOnceLookedAt });

  expect(story.best.other).toBeCloseTo(sixth, 5);
});

test("explains every key move without waiting to hear what other players would do there", async () => {
  const game = recordedGame("chesscom-031");
  const { analysis } = await analyseRecorded("chesscom-031");
  const { promise: guesses, resolve } = Promise.withResolvers();
  const updates = [];
  const analysing = analyseGame(game, recordedEngine(game), {
    guessMoves: async (positions) => (positions.length - 1 === analysis.story.turn ? null : guesses),
    onUpdate: (update) => update.moments && updates.push(update),
  });

  await vi.waitFor(() => expect(updates.at(-1).moments).toHaveLength(analysis.moments.length));
  expect(updates.at(-1).phase).toBe("explaining");
  resolve(null);

  expect(await analysing).toMatchObject({ phase: "complete", story: analysis.story });
});
