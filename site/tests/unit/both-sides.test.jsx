import { readFileSync } from "node:fs";
import path from "node:path";
import { act, fireEvent, screen } from "@testing-library/react";
import { otherSide } from "@insights/board.js";
import { createGame } from "@insights/game.js";
import { contrastOf, luminanceOf } from "@/board/colours.js";
import { ChancesArea } from "@/components/Chart.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { compareMaterial } from "@/game/material.js";
import { clocksAt } from "@/game/view.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { GameView } from "@/pages/game/GameView.jsx";
import { Reading } from "@/pages/game/Reading.jsx";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/hooks/useSeen.js", () => ({ useSeen: () => undefined, useSeenOnce: () => undefined }));

const SIDES = ["white", "black"];
const RECORDED = { white: "chesscom-031", black: "chesscom-014" };
const TRIED = {
  white: { squares: ["a4", "c2"], heading: "Qxc2 isn’t best" },
  black: { squares: ["h6", "g7"], heading: "Bg7 isn’t best" },
};
const WHITE_IS_BEHIND = 27;
const LIBRARY = {
  players: [["chesscom", "somebody"]],
  problems: [],
  beingRead: new Set(),
  asking: new Set(),
  batch: { id: 0, toRead: [], read: 0, total: 0, isNew: false },
  engineProblem: null,
};

const styles = (...file) => readFileSync(path.resolve(import.meta.dirname, "../../src", ...file), "utf8");
const all = (selector) => [...document.querySelectorAll(selector)];
const colourOf = (part) => part.getAttribute("class").match(/__part--(\w+)/)[1];
const barColours = () => {
  const [bar] = all(".chance-bar");
  return { yours: colourOf(bar.firstElementChild), theirs: colourOf(bar) };
};
const graphColours = () => {
  const [theirs, yours] = all(".chart [class^='chart__part--']").map(colourOf);
  return { yours, theirs };
};
const timeColours = () => {
  const middle = document.querySelector(".times").viewBox.baseVal.height / 2;
  const bars = all(".times [class^='times__bar--']:not(.times__bar--turn)").map((bar) => ({
    isYours: Number(bar.getAttribute("y")) < middle,
    colour: bar.getAttribute("class").match(/times__bar--(\w+)/)[1],
  }));
  const coloursOf = (yours) => [
    ...new Set(bars.filter(({ isYours }) => isYours === yours).map(({ colour }) => colour)),
  ];
  return { yours: coloursOf(true).join(), theirs: coloursOf(false).join() };
};
const ranks = () => document.querySelector(".board__ranks").textContent;

function seenBy(side, { moves, players, ...game }) {
  const isTheirs = side !== game.side;
  return createGame({
    ...game,
    side,
    players: isTheirs ? { you: players.opponent, opponent: players.you } : players,
    moves: moves.map(({ san }) => san),
    clocks: moves.map(({ clock }) => clock),
  });
}

async function listRecorded(side) {
  const { game, analysis } = await analyseRecorded(RECORDED[side]);
  expect(game.side).toEqual(side);
  useLibrary.mockReturnValue({ ...LIBRARY, games: [{ ...game, playedAt: 0 }], storyOf: () => analysis });
  return { game, analysis };
}

beforeEach(() => {
  sessionStorage.clear();
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(sayItIsLosing), stop: vi.fn() });
});

test("one position looks the same to both players, turned around", () => {
  const [asWhite, asBlack] = SIDES.map((side) => {
    const game = seenBy(side, recordedGame(RECORDED.white));
    const fen = game.positions[WHITE_IS_BEHIND];
    const { unmount } = renderInEnglish(
      <PlayedBoard
        game={game}
        chance={side === "white" ? 4 : 96}
        clocks={clocksAt(game, WHITE_IS_BEHIND)}
        material={compareMaterial(fen, side)}
        fen={fen}
        label="Board"
      />,
    );
    const [above, below] = all(".player").map(({ textContent }) => textContent.replace(/^(You|Opponent)/, ""));
    const share = parseFloat(document.querySelector(".chance-bar > div").style.height);
    const { yours, theirs } = barColours();
    const seen = { above, below, ranks: ranks(), shares: { [yours]: share, [theirs]: 100 - share } };
    unmount();
    return seen;
  });

  expect(asWhite.ranks).toEqual("87654321");
  expect(asBlack.ranks).toEqual("12345678");
  expect(asWhite.above).toContain("+1");
  expect([asBlack.above, asBlack.below]).toEqual([asWhite.below, asWhite.above]);
  expect(asWhite.shares).toEqual({ white: 4, black: 96 });
  expect(asBlack.shares).toEqual(asWhite.shares);
});

describe.each(SIDES)("a game with %s", (side) => {
  const colours = { yours: side, theirs: otherSide(side) };

  test("has its colours while it's read, and none where it isn't read yet", () => {
    const game = recordedGame(RECORDED[side]);
    renderInEnglish(<Reading game={game} chances={[50, 55, 60]} />);

    expect(barColours()).toEqual(colours);
    expect(graphColours()).toEqual(colours);
    const read = (2 / game.moves.length) * document.querySelector(".chart").viewBox.baseVal.width;
    for (const part of all("[class^='chart__part--']")) {
      const furthest = Math.max(...Array.from(part.getAttribute("d").matchAll(/[MLH]([\d.]+)/g), ([, x]) => Number(x)));
      expect(furthest).toBeCloseTo(read, 0);
    }
  });

  test("has no colours in its graph before anything is read", () => {
    renderInEnglish(<ChancesArea chances={[]} plies={40} side={side} label="Chances" />);

    expect(screen.getByRole("img", { name: "Chances" })).toBeVisible();
    expect(all("[class^='chart__part--']")).toEqual([]);
  });

  test("has its colours on its own page", async () => {
    const { game, analysis } = await listRecorded(side);
    renderInEnglish(<GameView game={game} analysis={analysis} line={null} onTryAgain={vi.fn()} />);

    expect(barColours()).toEqual(colours);
    expect(graphColours()).toEqual(colours);
    expect(timeColours()).toEqual(colours);
    expect(ranks()).toEqual(side === "white" ? "87654321" : "12345678");
  });

  test("has its colours after a tried move, with chances that are the player's own", async () => {
    const { game, analysis } = await listRecorded(side);
    const isLost = (fen) => fen.split(" ")[1] === game.colour;
    createBrowserEngine.mockReturnValue({
      evaluate: async (fen) => ({ ...(await sayItIsLosing(fen)), cp: isLost(fen) ? -1000 : 1000 }),
      stop: vi.fn(),
    });
    renderInEnglish(<GameView game={game} analysis={analysis} line={null} onTryAgain={vi.fn()} />);
    const { squares, heading } = TRIED[side];

    for (const square of squares) {
      await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${square}\\b`) })));
    }

    expect(document.querySelector(".card h2")).toHaveTextContent(heading);
    expect(document.querySelector(".card")).toHaveTextContent("Their best answer is");
    expect(barColours()).toEqual(colours);
    expect(parseFloat(document.querySelector(".chance-bar > div").style.height)).toBeLessThan(10);
    expect(ranks()).toEqual(side === "white" ? "87654321" : "12345678");
  });

  test("has a line in the list that goes up when the player does well", async () => {
    const { analysis } = await listRecorded(side);
    renderInEnglish(<GamesPage />);

    const line = document.querySelector(".chances-line__line");
    const { height } = line.closest("svg").viewBox.baseVal;
    const heights = Array.from(line.getAttribute("d").matchAll(/ ([\d.]+)/g), ([, y]) => 100 * (1 - y / height));
    expect(heights).toHaveLength(analysis.chances.length);
    heights.forEach((share, ply) => expect(share).toBeCloseTo(analysis.chances[ply], 0));
    expect(all("[class^='chart__part--']")).toEqual([]);
  });

  test("has its colours when its mistakes are replayed", async () => {
    await listRecorded(side);
    await act(async () => renderInEnglish(<PracticePage />));

    expect(barColours()).toEqual(colours);
    expect(ranks()).toEqual(side === "white" ? "87654321" : "12345678");
  });
});

test.each([
  [["components", "Chart.css"], "chart__part", "fill", "side"],
  [["components", "GameFrame.css"], "chance-bar__part", "background", "side"],
  [["components", "Chart.css"], "times__bar", "fill", "time"],
])("%j gives White's %s the light colour and Black's the dark one", (file, block, property, token) => {
  const css = styles(...file);

  for (const side of SIDES) {
    const [, colour] = css.match(new RegExp(`\\.${block}--${side} \\{\\s*${property}: var\\((.+?)\\);\\s*\\}`));
    expect(colour).toEqual(`--${side}-${token}`);
  }
});

describe.each(["dark", "light"])("in %s mode", (mode) => {
  const [dark, light] = styles("styles", "tokens.css").split("@media (prefers-color-scheme: light)");
  const colourOf = (token) => {
    const [inDark, inLight] = [dark, light].map((css) => css.match(new RegExp(`--${token}: (#\\w{6});`))?.[1]);
    return mode === "light" ? (inLight ?? inDark) : inDark;
  };
  const contrast = (a, b) => contrastOf(colourOf(a), colourOf(b));

  test.each(["side", "time"])("White's %s is light and Black's is dark", (kind) => {
    expect(luminanceOf(colourOf(`white-${kind}`))).toBeGreaterThan(luminanceOf(colourOf(`black-${kind}`)));
    expect(contrast(`white-${kind}`, `black-${kind}`)).toBeGreaterThan(3);
  });

  test.each(["chart-middle", "chart-cursor", "chart-good", "chart-bad"])("%s shows on both players' parts", (line) => {
    expect(contrast(line, "white-side")).toBeGreaterThan(3);
    expect(contrast(line, "black-side")).toBeGreaterThan(3);
  });

  test("Black's part doesn't look like the page or like what isn't read yet", () => {
    for (const behind of ["background", "background-dark", "card"]) {
      expect(contrast("black-side", behind)).toBeGreaterThan(1.35);
    }
  });

  test("the time bars show on the page", () => {
    for (const side of SIDES) expect(contrast(`${side}-time`, "background")).toBeGreaterThan(3);
  });
});
