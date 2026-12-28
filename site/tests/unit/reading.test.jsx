import { act } from "react";
import { screen } from "@testing-library/react";
import { download } from "@/engine/download.js";
import { Reading } from "@/pages/game/Reading.jsx";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/motion.js", () => ({ prefersStillness: () => true }));

const GAME = recordedGame("chesscom-031");
const CHANCES = GAME.positions.map(() => 50);
const CHECK = { step: "check", movesAhead: 7, checking: [3, 8, 12], looked: 1_770_000, done: 0.1 };
const DIG = { step: "dig", movesAhead: 10, checking: [12, 8], checked: [3], looked: 10_124_000, done: 0.5 };

const show = (chances, props) => renderInEnglish(<Reading game={GAME} chances={chances} {...props} />);
const marks = ({ container }, kind) => container.querySelectorAll(`.checked-moves__${kind}`).length;
const piecesOn = ({ container }) => container.querySelector(".board").innerHTML;
const done = () => screen.getByRole("progressbar").value;
const title = () => screen.getByRole("heading", { level: 1 }).textContent;

const receive = (share) => act(() => download.set({ share, isReady: false }));
const finishDownload = () => act(() => download.set({ share: null, isReady: true }));
const row = ({ container }) => container.querySelector(".reading__step").textContent;

beforeEach(() => download.set({ share: null, isReady: false }));

test("counts the moves during the first read", () => {
  const page = show(CHANCES.slice(0, 5), { deeper: { looked: 50_000 } });

  expect(screen.getByText(/^Move 2 of/)).toBeVisible();
  expect(screen.getByText("0.05M positions")).toBeVisible();
  expect([marks(page, "now"), marks(page, "done")]).toEqual([0, 0]);
});

test("marks the biggest swings while it checks them", () => {
  const page = show(CHANCES, { deeper: CHECK });

  expect(title()).toEqual("Reading your game");
  expect(screen.getByText("Looking 7 moves ahead")).toBeVisible();
  expect(screen.getByText("1.77M positions")).toBeVisible();
  expect([marks(page, "now"), marks(page, "done")]).toEqual([3, 0]);
});

test("names the move it's checking, and shows its position on the board", () => {
  const page = show(CHANCES, { deeper: DIG });
  const checked = piecesOn(page);

  expect(title()).toEqual("Reading move 7");
  expect(screen.getByText("Looking 10 moves ahead")).toBeVisible();
  expect(screen.getByText("10.12M positions")).toBeVisible();
  expect([marks(page, "now"), marks(page, "done")]).toEqual([2, 1]);
  page.unmount();
  expect(checked).toEqual(piecesOn(show(CHANCES, { focus: 12 })));
});

test("keeps the board on the move that the player came for", () => {
  const page = show(CHANCES, { deeper: DIG, focus: 3 });
  const shown = piecesOn(page);
  page.unmount();

  expect(shown).toEqual(piecesOn(show(CHANCES, { focus: 3 })));
});

test("fills the bar with the engine's progress, after the share of the first read", () => {
  const values = [
    { chances: CHANCES.slice(0, 5) },
    { deeper: CHECK },
    { deeper: DIG },
    { deeper: { ...DIG, isRead: true } },
  ].map(({ chances, ...props }) => {
    const { unmount } = show(chances ?? CHANCES, props);
    const value = done();
    unmount();
    return value;
  });

  expect(values[0]).toBeLessThan(0.2);
  expect(values.slice(1)).toEqual([expect.closeTo(0.28), expect.closeTo(0.6), 1]);
});

test("counts nothing until the engine has started", () => {
  show([]);

  expect(screen.queryByText(/positions/)).toBeNull();
});

describe("while Stockfish downloads", () => {
  const nextFrames = () => act(() => new Promise((resolve) => setTimeout(resolve, 100)));
  const settled = async (value) => {
    await nextFrames();
    expect(done()).toBeCloseTo(value);
  };

  test("says how much has arrived, then names the first move", async () => {
    const page = show([], { needsStockfish: true });
    expect(row(page).trim()).toEqual("");

    receive(0.5);
    expect(row(page)).toEqual("Downloading Stockfish0.92 MB");
    await settled(0.25);

    finishDownload();
    expect(row(page)).toEqual("Move 1 of 20");
    await settled(0.5);
  });

  test("never moves the bar back for a game that was begun before", async () => {
    const page = show(CHANCES, { deeper: DIG, needsStockfish: true });
    const before = done();

    receive(0.1);
    expect(row(page)).toEqual("Downloading Stockfish0.18 MB");
    expect(done()).toEqual(before);

    finishDownload();
    expect(row(page)).toEqual("Looking 10 moves ahead10.12M positions");
    await settled(0.8);
  });

  test("doesn't mention it for a game that doesn't need it", async () => {
    const page = show([]);
    receive(0.5);

    expect(row(page)).toEqual("Move 1 of 20");
    await settled(0);
  });
});
