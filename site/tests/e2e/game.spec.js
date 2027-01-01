import { createHash } from "node:crypto";
import {
  afterASecond,
  addressOf,
  card,
  expect,
  gameCalled,
  heading,
  holdDownload,
  holdEngine,
  isExplained,
  showMoves,
  playOn,
  test,
  title,
} from "./fixtures.js";
import { DOUBLE_TAP_MS } from "../../src/double-press.js";
import { replayEngine } from "./recorded-engine.js";

const MAIN_HEADING = "Move 14 decided it";

async function receiveReports(page, types) {
  const reports = [];
  await page.route("**/report", async (route) => {
    const body = route.request().postData();
    const hash = createHash("sha256").update(body).digest("hex");
    expect(route.request().headers()["x-amz-content-sha256"]).toEqual(hash);
    const report = JSON.parse(body);
    if (types.includes(report.type)) reports.push(report);
    await route.fulfill({ status: 204 });
  });
  return reports;
}

test("plays through a better move with the buttons, then their reply", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(heading(page)).toContainText("14.Qxc2");
  const placement = () =>
    page.locator(".game__position .piece").evaluateAll((pieces) => pieces.map(({ style }) => style.translate).join());
  const end = await placement();

  await page.getByRole("button", { name: "Previous move", exact: true }).click();
  await expect.poll(placement).not.toEqual(end);
  await page.getByRole("button", { name: "Next move", exact: true }).click();
  await expect.poll(placement).toEqual(end);
  await page.getByRole("button", { name: "Back to 14.Nb5" }).click();
  await page.getByRole("button", { name: "What it allows" }).click();

  await expect(heading(page)).toContainText("After 14.Nb5");
});

test("plays a win through to the end, answering for the opponent, and says what it won", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-014")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(card(page)).toContainText("It takes 2 moves");

  await page.getByRole("button", { name: "b8, knight, Black" }).click();
  await page.getByLabel("c6", { exact: true }).click();
  await expect(heading(page)).toHaveText("Nc6 works");

  await page.getByRole("button", { name: "Find move 2 of 2" }).click();
  await expect(card(page)).toContainText("They answered Nc3. Find move 2 of 2.");
  await afterASecond(page);
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(card(page)).toContainText("It was Qxd4.");
  await page.getByRole("button", { name: /, queen, Black/ }).click();
  await page.getByRole("button", { name: /^d4, / }).click();
  await expect(heading(page)).toHaveText("That’s the whole line");
  await expect(card(page)).toContainText("You’ve won a pawn.");

  await page.getByRole("button", { name: "Play it again" }).click();
  await expect(heading(page)).toHaveText("What would you play?");

  await page.goto(addressOf(gameCalled("chesscom-003")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(card(page)).toContainText("It was Qxh8.");
  await page.getByRole("button", { name: /, queen, White/ }).click();
  await page.getByRole("button", { name: /^h8, rook/ }).click();
  await expect(heading(page)).toHaveText("Qxh8 works");
  await expect(card(page)).toContainText("You’ve won a rook.");
});

test("keeps the answer to itself until it's asked for", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-014")));
  await expect(card(page)).toContainText("You could have won a pawn within 2 moves.");
  await expect(page.locator(".arrow")).toHaveCount(0);
  for (const part of [".card", ".advice", ".moments"]) await expect(page.locator(part)).not.toContainText("Nc6");

  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(card(page)).toContainText("15…\u2060Nc6 wins a pawn within 2 moves.");
  await page.getByRole("button", { name: /^Back to 15…/ }).click();

  await expect(card(page)).toContainText("15…\u2060Nc6 wins a pawn within 2 moves.");
  await expect(page.locator(".arrow")).toHaveCount(1);
});

test("explains each move that mattered, and keeps that while stepping away from it", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const queenMove = page.getByRole("button", { name: /13\.Qa4/ });
  await expect(queenMove.locator(".move-text")).toHaveCount(0);

  await queenMove.click();
  await expect(queenMove).toHaveAttribute("aria-pressed", "true");
  await expect(queenMove.locator(".move-text").first()).toBeVisible();
  await expect(heading(page)).toHaveText("13.Qa4");
  await expect(card(page)).toContainText("13.Qa4 puts your queen where their bishop can take it.");
  await expect(card(page).getByRole("button", { name: /^Back to/ })).toHaveCount(0);

  await page.getByRole("button", { name: "First move", exact: true }).click();
  await expect(heading(page)).toHaveText("13.Qa4");
  await expect(page.locator(".move-text")).toHaveCount(0);
  await expect(card(page).getByRole("button", { name: "Show a better move" })).toBeVisible();
  await card(page).getByRole("button", { name: "Back to 13.Qa4" }).click();
  await expect(page.getByRole("slider", { name: "Your chances" })).toHaveValue("25");

  await page.getByRole("button", { name: /14\.Nb5/ }).click();
  await expect(heading(page)).toHaveText(MAIN_HEADING);
});

test("keeps the card's promise to find the mate", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
  await expect(heading(page)).toHaveText("Find the mate");
  await expect(page.locator(".board__prompt")).toHaveCount(0);

  await page.getByRole("button", { name: "Show me" }).click();

  await expect(card(page)).toContainText(/It was .*#\. Play it on the board\./);
});

test("opens on the move that the card was about, then forgets the card, so a copied link is just a game", async ({
  page,
  context,
}) => {
  await page.goto(`${addressOf(gameCalled("chesscom-031"), { card: true, move: 24 })}&card=stockfish`);
  await expect(heading(page)).toHaveText("13.Qa4");
  const link = page.url();
  expect(link).not.toMatch(/[&#](?:from|card|move)=/);

  await page.reload();
  await expect(heading(page)).toHaveText(MAIN_HEADING);

  const friend = await context.browser().newContext({ baseURL: new URL(link).origin });
  await replayEngine(friend);
  const theirPage = await friend.newPage();
  await theirPage.goto(link);
  await expect(heading(theirPage)).toHaveText(MAIN_HEADING);
  expect(await theirPage.evaluate(() => Object.keys(localStorage))).not.toContain("players");
  await friend.close();
});

test("steps through the game with the buttons, the keys, the slider and the move list", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await isExplained(page);
  const slider = page.getByRole("slider", { name: "Your chances" });
  const current = page.locator(".move-list [aria-current]");
  await showMoves(page);
  const [theirs, yours] = [page.locator(".player").first(), page.locator(".player").last()];
  const step = (name) => page.getByRole("button", { name, exact: true }).click();
  await expect(slider).toHaveValue("27");
  await expect(current).toHaveText("Nb5");

  await step("Next move");
  await expect(slider).toHaveValue("28");
  await step("Previous move");
  await step("Previous move");
  await expect(slider).toHaveValue("26");
  await step("First move");
  await expect(slider).toHaveValue("0");
  await expect(page.getByRole("button", { name: "Previous move", exact: true })).toBeDisabled();
  await expect(page.locator(".player__material")).toHaveCount(0);
  await step("Last move");
  await expect(slider).toHaveAttribute("max", await slider.inputValue());
  await expect(theirs.locator(".player__material")).toContainText("+");
  await expect(yours.locator(".player__material b")).toHaveCount(0);

  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveValue("39");
  await page.keyboard.press("Home");
  await expect(current).toHaveCount(0);
  await page.keyboard.press("End");
  await expect(page.locator(".chances b")).toContainText("20…");

  await slider.focus();
  await page.keyboard.press("Home");
  await expect(page.locator(".chances b")).toHaveText("Start, 53%");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".chances b")).toContainText("1.");

  await page.locator(".move-list").getByRole("button", { name: "Qa4", exact: true }).click();
  await expect(heading(page)).toHaveText("13.Qa4");
});

test("drags a piece to try a move, on a board turned to Black's side", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-014")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(heading(page)).toHaveText("What would you play?");
  const { x, y, width } = await page.locator(".board").boundingBox();
  const centreOf = (column, row) => [x + ((column + 0.5) * width) / 8, y + ((row + 0.5) * width) / 8];

  await page.mouse.move(...centreOf(6, 7));
  await page.mouse.down();
  await page.mouse.move(...centreOf(6, 6), { steps: 4 });
  await page.mouse.move(...centreOf(5, 5), { steps: 4 });
  await page.mouse.up();

  await expect(heading(page)).toHaveText("Nc6 works");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

  const square = async (page, name) => {
    const { x, y, width } = await page.locator(".game__position .board").boundingBox();
    const [column, row] = ["abcdefgh".indexOf(name[0]), 8 - Number(name[1])];
    return { x: x + ((column + 0.5) * width) / 8, y: y + ((row + 0.5) * width) / 8 };
  };

  async function swipe(page, from, { across = 0, down = 0 }) {
    const session = await page.context().newCDPSession(page);
    const { x, y } = await square(page, from);
    const touch = (type, share) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: x + across * share, y: y + down * share }],
      });
    await touch("touchStart", 0);
    for (const share of [0.2, 0.4, 0.6, 0.8, 1]) await touch("touchMove", share);
    await touch("touchEnd", 1);
  }

  async function comesToRest(scrolled) {
    let last = null;
    const hasMoved = async () => last !== (last = await scrolled());
    await expect.poll(hasMoved, { intervals: [200] }).toBe(false);
  }

  const tap = async (page, name) => {
    const { x, y } = await square(page, name);
    await page.touchscreen.tap(x, y);
  };

  test("scrolls past the board without playing, and tries a move by tapping or dragging", async ({ page }) => {
    await page.goto(addressOf(gameCalled("chesscom-031")));
    await isExplained(page);
    const scrolled = () => page.evaluate(() => Math.round(scrollY));
    const picked = page.locator(".square--picked");
    const before = await scrolled();

    for (const pressed of ["h2", "a4"]) await swipe(page, pressed, { down: -50 });

    await expect.poll(scrolled).toBeGreaterThan(before);
    await comesToRest(scrolled);
    await expect(heading(page)).toHaveText(MAIN_HEADING);
    await expect(picked).toHaveCount(0);

    await tap(page, "a4");
    await expect(picked).toHaveAccessibleName("a4, queen, White");
    await tap(page, "a7");
    await expect(heading(page)).toHaveText("Qxa7+ isn’t best");
    await expect(card(page)).toContainText("puts your queen where their king can take it");
    await expect(card(page).locator(".card__text p")).toBeInViewport({ ratio: 1 });

    await page.getByRole("button", { name: "See what follows" }).click();
    await expect(card(page)).toContainText(/The engine expects 14….?Kxa7/);

    await page.getByRole("button", { name: /^Back to 14/ }).click();
    await expect(heading(page)).toHaveText(MAIN_HEADING);

    await tap(page, "a4");
    await expect(picked).toHaveCount(1);
    const { width } = await page.locator(".game__position .board").boundingBox();
    const still = await scrolled();
    await swipe(page, "a4", { across: width / 4, down: width / 4 });

    await expect(heading(page)).toHaveText("Qxc2 works");
    expect(await scrolled()).toEqual(still);
  });

  test("keeps a tapped move when the page moves under the finger to show its answer", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(addressOf(gameCalled("chesscom-031")));
    await isExplained(page);
    await page.evaluate(() => scrollTo(0, 0));

    await tap(page, "a4");
    await expect(page.locator(".square--picked")).toHaveCount(1);
    const { y } = await square(page, "b5");
    await tap(page, "b5");

    const steps = page.locator(".steps");
    await expect.poll(async () => (await steps.boundingBox()).y).toBeLessThan(y);
    await expect(heading(page)).toHaveText(/^Qb5 /);
  });
});

test("shows on the board where a move in the text goes", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(heading(page)).toHaveText(MAIN_HEADING);
  await expect(page.locator(".pointed")).toHaveCount(0);

  await card(page).getByText("Bxa4", { exact: true }).hover();

  const board = await page.locator(".game__position .board").boundingBox();
  const square = board.width / 8;
  const pointed = await page.locator(".pointed").boundingBox();
  expect(Math.floor((pointed.x + pointed.width / 2 - board.x) / square)).toEqual(0);
  expect(Math.floor((pointed.y + pointed.height / 2 - board.y) / square)).toEqual(4);
  await expect(page.locator(".pointed")).toHaveCSS("background-color", "rgb(51, 181, 255)");
  await page.emulateMedia({ forcedColors: "active" });
  await expect(page.locator(".pointed")).toHaveCSS("background-color", "rgb(51, 181, 255)");
  await title(page).hover();
  await expect(page.locator(".pointed")).toHaveCount(0);
});

test("answers the capture that looks good against a better move", async ({ page }) => {
  const whatIf = /^What if 52….?Bxb6\?$/;
  await page.goto(addressOf(gameCalled("chesscom-054")));
  await expect(page.locator(".advice")).toBeVisible();
  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(heading(page)).toHaveText("52.cxb6");
  expect(await page.getByRole("button", { name: whatIf }).innerText()).toMatch(/^What if \S/);
  await page.getByRole("button", { name: whatIf }).locator(".move-text").hover();
  await expect(page.locator(".pointed")).toBeVisible();

  await page.getByRole("button", { name: whatIf }).click();

  await expect(heading(page)).toHaveText(whatIf);
  await expect(card(page)).toContainText(/Your answer is 53\.\S+\. The engine’s line: 52\.cxb6 Bxb6 53\./);
  await title(page).hover();
  await expect(page.locator(".pointed")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^What if/ })).toHaveCount(0);
});

test("uses the board colours on the card's link, and remembers them for that site", async ({ page }) => {
  const board = page.locator(".board").first();
  await page.goto(`${addressOf(gameCalled("lichess-113"))}&board=d9e0e6-315991`);
  await isExplained(page);
  await expect(board).toHaveCSS("--square", "#d9e0e6");
  await expect(board).toHaveCSS("--square-dark", "#315991");

  await page.goto(addressOf(gameCalled("lichess-204")));
  await isExplained(page);
  await expect(board).toHaveCSS("--square-dark", "#315991");

  await page.goto(addressOf(gameCalled("chesscom-031")));
  await isExplained(page);
  await expect(board).toHaveCSS("--square-dark", "#739552");
});

test("asks the engine only once for the same game", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-003")));
  await isExplained(page);
  const engines = [];
  page.on("worker", (worker) => engines.push(worker.url()));

  await page.reload();
  await expect(title(page)).toHaveText("You missed a free rook");

  expect(engines).toEqual([]);
});

test("stops the engine while the tab is hidden, and carries on afterwards", async ({ page }) => {
  await page.addInitScript(() => {
    window.engines = 0;
    const { Worker: RealWorker } = window;
    window.Worker = class extends RealWorker {
      constructor(...options) {
        super(...options);
        window.engines++;
      }
      terminate() {
        window.engines--;
        super.terminate();
      }
    };
    let state = "visible";
    Object.defineProperty(document, "visibilityState", { get: () => state });
    window.setVisibility = (next) => {
      state = next;
      document.dispatchEvent(new Event("visibilitychange"));
    };
  });
  const release = await holdEngine(page);
  const engines = () => page.evaluate(() => window.engines);
  await page.goto(addressOf(gameCalled("chesscom-062")));
  await expect.poll(engines).toBeGreaterThan(0);

  await page.evaluate(() => window.setVisibility("hidden"));
  expect(await engines()).toBe(0);
  release();
  await page.waitForTimeout(500);
  expect(await engines()).toBe(0);
  await expect(page.locator(".advice")).toHaveCount(0);

  await page.evaluate(() => window.setVisibility("visible"));
  await expect(page.locator(".advice")).toBeVisible();
});

test("says that Stockfish is downloading, and downloads it again when asked", async ({ page }) => {
  const step = page.locator(".reading__step");
  const { drop } = await holdDownload(page);
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(step).toHaveText("Downloading Stockfish0.00 MB");
  drop();
  await expect(title(page)).toHaveText("Couldn’t download Stockfish");

  const { release } = await holdDownload(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(step).toHaveText("Downloading Stockfish0.00 MB");
  release();

  await expect(title(page)).toHaveText("Winning twice, then lost");
});

test("works in a browser that refuses to keep anything", async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      });
    }
  });

  await page.goto(addressOf(gameCalled("chesscom-031")));

  await expect(title(page)).toHaveText("Winning twice, then lost");
});

test("says when it's your turn, marks a wrong and a right move, and counts how it was found", async ({ page }) => {
  const reports = await receiveReports(page, ["use"]);
  await page.clock.install();
  await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
  const board = page.locator(".game__position .board");
  const play = playOn(board);
  await expect(board.locator(".board__prompt")).toHaveCSS("opacity", "1");
  await expect(board.locator(".board__prompt")).toHaveText("White to playFind the mate");
  await expect(board.locator(".board__prompt")).toHaveCSS("pointer-events", "none");
  await board.click({ position: { x: 5, y: 5 } });
  await expect(board.locator(".board__prompt")).toHaveCount(0);
  await board.click({ position: { x: 5, y: 5 } });
  await expect(board.locator(".board__prompt")).toHaveCount(0);
  await expect(card(page)).toContainText("Your turn");
  await expect(card(page)).toContainText("Make your move on the board.");

  await play("e5", "g5");
  await expect(board.locator(".verdict--bad")).toBeVisible();
  await expect(card(page).locator(".mark--bad")).toBeVisible();
  await expect(card(page)).not.toContainText("Your turn");
  await page.clock.runFor(DOUBLE_TAP_MS);
  await play("g5", "d5");
  await expect(board.locator(".verdict--good")).toBeVisible();
  await expect(heading(page)).toHaveText("Checkmate");
  await page.clock.runFor(16_000);

  await expect.poll(() => reports).toHaveLength(1);
  expect(reports[0].counts).toMatchObject({ startTry: 1, miss: 1, solveLater: 1 });
  expect(reports[0].counts).not.toHaveProperty("solveFirst");

  await page.getByRole("button", { name: /^Back to \d/ }).click();
  await expect(card(page)).not.toContainText("Your turn");
  await page.getByRole("button", { name: "Find the mate" }).click();
  await play("e5", "d5");
  await page.clock.runFor(16_000);
  await expect.poll(() => reports).toHaveLength(2);
  expect(reports[1].counts).toEqual({ leaveTry: 1 });
});

test("reports a visit from the card and what was useful, without saying who or which game", async ({ page }) => {
  const reports = await receiveReports(page, ["visit", "player", "card", "analysis", "feedback"]);
  const game = gameCalled("chesscom-031");
  await page.goto(`${addressOf(game, { card: true, move: 26 })}&card=stockfish&version=1.10.0`);
  await isExplained(page);
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(page.getByText("Thanks, glad it helped.")).toBeVisible();

  await expect.poll(() => reports).toHaveLength(5);
  expect(Object.fromEntries(reports.map(({ type, ...report }) => [type, report]))).toEqual({
    visit: expect.objectContaining({ isNew: true, from: "card", hasExtension: true }),
    player: { site: "chesscom", rating: 1000, speed: "blitz" },
    card: { hasStockfish: true, version: "1.10.0", why: null },
    analysis: {
      moves: game.moves.length,
      ms: expect.any(Number),
      storyMs: expect.any(Number),
      leftMs: null,
      leftTo: null,
      cardKind: "unanswered",
      browser: expect.stringMatching(/^(Headless)?Chrome \d+$/),
      system: expect.any(String),
      cores: expect.any(Number),
      memory: expect.any(Number),
      isPhone: false,
      isAutomated: true,
      build: "local",
    },
    feedback: {
      isUseful: true,
      reasons: [],
      note: "",
      kind: "ignoredThreat",
      position: game.positions[26],
      move: "Nb5",
      language: "en",
      sentence: expect.stringContaining("taking your queen"),
    },
  });
  expect(JSON.stringify(reports)).not.toMatch(/Opponent|chesscom-031|1064|1052/);

  await page.reload();
  await isExplained(page);
  expect(reports).toHaveLength(5);
});
