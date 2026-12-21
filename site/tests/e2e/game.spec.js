import { expect, test } from "@playwright/test";
import { addressOf, gameCalled } from "./fixtures.js";

const card = (page) => page.locator(".card").first();
const heading = (page) => card(page).getByRole("heading", { level: 2 });

test("explains a game carried in the link, without asking either site", async ({ page }) => {
  const outside = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://localhost")) outside.push(request.url());
  });

  await page.goto(addressOf(gameCalled("chesscom-031")));

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
  await expect(heading(page)).toHaveText("Move 14 decided it");
  await expect(card(page)).toContainText("They were already threatening Bxa4, taking your queen.");
  expect(outside).toEqual([]);
});

test("lets you try the move again, and answers a bad and a good move", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(heading(page)).toHaveText("What would you play?");

  await page.getByRole("button", { name: "c3, knight, White" }).click();
  await page.getByRole("button", { name: "d5", exact: true }).click();
  await expect(heading(page)).toHaveText("Nd5 isn’t it");
  await expect(card(page)).toContainText("Bxa4");

  await page.getByRole("button", { name: "Take it back" }).click();
  await page.getByRole("button", { name: "a4, queen, White" }).click();
  await page.getByRole("button", { name: "c2, bishop, Black" }).click();
  await expect(heading(page)).toHaveText("Qxc2 works");
  await expect(card(page).getByRole("button", { name: "Take it back" })).toHaveCount(0);

  await page.getByRole("button", { name: "See what comes next" }).click();
  await expect(heading(page)).toHaveText("14.Qxc2");
  await expect(card(page)).toContainText(/The engine’s line: 14\.Qxc2 \S+ 15\.\S+/);
});

test("plays through a better move and their reply", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));

  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(heading(page)).toContainText("14.Qxc2");
  await page.getByRole("button", { name: "Back to the game" }).click();
  await page.getByRole("button", { name: "Show their reply" }).click();

  await expect(heading(page)).toContainText("After 14.Nb5");
});

test("plays a win through to the end, answering for the opponent", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-014")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(card(page)).toContainText("It takes 2 moves");

  await page.getByRole("button", { name: "b8, knight, Black" }).click();
  await page.getByLabel("c6", { exact: true }).click();

  await expect(card(page)).toContainText("They answered Nc3. Find move 2 of 2.");
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(card(page)).toContainText("It was Qxd4.");
  await page.getByRole("button", { name: /, queen, Black/ }).click();
  await page.getByRole("button", { name: /^d4, / }).click();
  await expect(heading(page)).toHaveText("That’s the whole line");
  await expect(card(page)).toContainText("You’ve won a pawn.");

  await page.getByRole("button", { name: "Play it again" }).click();
  await expect(heading(page)).toHaveText("What would you play?");
});

test("keeps the answer to itself until it's asked for", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-014")));
  await expect(card(page)).toContainText("You could have won a pawn within 2 moves.");
  await expect(page.locator(".arrow")).toHaveCount(0);
  for (const part of [".card", ".advice", ".moments"]) await expect(page.locator(part)).not.toContainText("Nc6");

  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(card(page)).toContainText("15…\u2060Nc6 wins a pawn within 2 moves.");
  await page.getByRole("button", { name: "Back to the game" }).click();

  await expect(card(page)).toContainText("15…\u2060Nc6 wins a pawn within 2 moves.");
  await expect(page.locator(".arrow")).toHaveCount(1);
});

test("says what a solved puzzle won, not that the game is over", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-003")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(card(page)).toContainText("It was Qxh8.");
  await page.getByRole("button", { name: /, queen, White/ }).click();
  await page.getByRole("button", { name: /^h8, rook/ }).click();

  await expect(heading(page)).toHaveText("Qxh8 works");
  await expect(card(page)).toContainText("You’ve won a rook.");
});

test("keeps the explanation while stepping away from its move, with a way back", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.getByRole("button", { name: /13\.Qa4/ }).click();
  await expect(heading(page)).toHaveText("13.Qa4");

  await page.getByRole("button", { name: "First move", exact: true }).click();
  await expect(heading(page)).toHaveText("13.Qa4");
  await expect(card(page).getByRole("button", { name: "Show a better move" })).toBeVisible();
  await expect(card(page).getByRole("button", { name: "See the turning point" })).toHaveCount(0);
  await card(page).getByRole("button", { name: "Back to 13.Qa4" }).click();
  await expect(page.getByRole("slider", { name: "Your chances" })).toHaveValue("25");
});

test("walks through a better line with the buttons", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.getByRole("button", { name: "Show a better move" }).click();
  const placement = () =>
    page.locator(".game__position .piece").evaluateAll((pieces) => pieces.map(({ style }) => style.translate).join());
  const end = await placement();

  await page.getByRole("button", { name: "Previous move", exact: true }).click();
  await expect.poll(placement).not.toEqual(end);
  await page.getByRole("button", { name: "Next move", exact: true }).click();
  await expect.poll(placement).toEqual(end);
});

test("brings the explanation into view when a key move is chosen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const row = page.getByRole("button", { name: /13\.Qa4/ });
  await row.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);

  await row.click();

  await expect(card(page).getByRole("button", { name: "Try it yourself" })).toBeInViewport();
  await expect(heading(page)).toBeInViewport();
});

test("goes to the place in the game where the chart is clicked", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const slider = page.getByRole("slider", { name: "Your chances" });
  await expect(slider).toBeVisible();
  const { width, height } = await page.locator(".chart").boundingBox();

  await page.locator(".chart").click({ position: { x: width / 2, y: height / 2 } });

  const [value, max] = [Number(await slider.inputValue()), Number(await slider.getAttribute("max"))];
  expect(Math.abs(value - max / 2)).toBeLessThanOrEqual(1);
});

test("keeps the board in view beside the whole story", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.locator(".move-list__move").last().scrollIntoViewIfNeeded();
  await page.locator(".move-list__move").last().click();

  const board = await page.locator(".game__position .board").boundingBox();
  expect(board.y).toBeGreaterThanOrEqual(0);
  expect(board.y + board.height).toBeLessThanOrEqual(720);
});

test("keeps every move on one line in the list", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-062")));
  await expect(page.locator(".move-list__move").first()).toBeVisible();

  for (const width of [900, 1280, 1492]) {
    await page.setViewportSize({ width, height: 800 });
    const heights = await page
      .locator(".move-list__move")
      .evaluateAll((moves) => moves.map((move) => move.getBoundingClientRect().height));
    expect(new Set(heights), `at ${width}`).toEqual(new Set([32]));
  }
});

test("lists the moves that mattered, and shows each one on the board", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const queenMove = page.getByRole("button", { name: /13\.Qa4/ });

  await queenMove.click();

  await expect(queenMove).toHaveAttribute("aria-pressed", "true");
  await expect(heading(page)).toHaveText("13.Qa4");
  await expect(card(page)).toContainText("13.Qa4 puts your queen where the bishop can take it.");
  await page.getByRole("button", { name: "See the turning point" }).click();
  await expect(heading(page)).toHaveText("Move 14 decided it");
});

test("keeps the card's promise to find the mate", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
  await expect(heading(page)).toHaveText("Find the mate");

  await page.getByRole("button", { name: "Show me" }).click();

  await expect(card(page)).toContainText(/It was .*#\. Play it on the board\./);
});

test("opens on the piece that the card was about", async ({ page }) => {
  await page.goto(addressOf(gameCalled("lichess-113"), { card: true }));

  await expect(heading(page)).toHaveText(/^33….*Bxh3/);
});

test("opens on the move that a card about the game's story was about", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031"), { card: true, move: 24 }));

  await expect(heading(page)).toHaveText("13.Qa4");
});

test("moves through the game with the keyboard", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const slider = page.getByRole("slider");
  await slider.focus();

  await page.keyboard.press("Home");
  await expect(page.locator(".chances b")).toHaveText("Start, 53%");
  await page.keyboard.press("ArrowRight");

  await expect(page.locator(".chances b")).toContainText("1.");
});

test("drags a piece to try a move", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(heading(page)).toHaveText("What would you play?");
  const board = page.locator(".board");
  const box = await board.boundingBox();
  const centreOf = (column, row) => [box.x + ((column + 0.5) * box.width) / 8, box.y + ((row + 0.5) * box.height) / 8];

  await page.mouse.move(...centreOf(0, 4));
  await page.mouse.down();
  await page.mouse.move(...centreOf(1, 5), { steps: 4 });
  await page.mouse.move(...centreOf(2, 6), { steps: 4 });
  await page.mouse.up();

  await expect(heading(page)).toHaveText("Qxc2 works");
});

for (const [width, height] of [
  [1280, 800],
  [1492, 1008],
  [1920, 970],
]) {
  test(`fills a ${width} by ${height} window, with the chart under the board`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(addressOf(gameCalled("chesscom-031")));
    const boxOf = (selector) => page.locator(selector).boundingBox();
    await expect(page.locator(".moments__note")).toHaveCount(0);

    const [board, chart, story] = [await boxOf(".game__position"), await boxOf(".chart"), await boxOf(".game__story")];
    expect(chart.width).toEqual(board.width);
    expect(chart.y).toBeGreaterThan(board.y + board.height);
    expect(chart.y + chart.height / 2).toBeLessThan(height);
    expect(board.width).toBeGreaterThan(width * 0.3);
    expect(board.x + width - story.x - story.width).toBeLessThanOrEqual(Math.max(96, width - 1424));
  });
}

test("steps through the game with the buttons under the board", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const slider = page.getByRole("slider", { name: "Your chances" });
  const step = (name) => page.getByRole("button", { name, exact: true }).click();
  await expect(slider).toHaveValue("27");

  await step("Next move");
  await expect(slider).toHaveValue("28");
  await step("Previous move");
  await step("Previous move");
  await expect(slider).toHaveValue("26");
  await step("First move");
  await expect(slider).toHaveValue("0");
  await expect(page.getByRole("button", { name: "Previous move", exact: true })).toBeDisabled();
  await step("Last move");
  await expect(slider).toHaveAttribute("max", await slider.inputValue());
});

test("only points at the board from the insight that it shows", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const queenMove = page.getByRole("button", { name: /13\.Qa4/ });
  await expect(queenMove).toBeVisible();
  await expect(queenMove.locator(".move-text")).toHaveCount(0);

  await queenMove.click();
  await expect(queenMove.locator(".move-text").first()).toBeVisible();

  await page.getByRole("button", { name: "First move", exact: true }).click();
  await expect(page.locator(".move-text")).toHaveCount(0);
});

test("shows on the board where a move in the text goes", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(heading(page)).toHaveText("Move 14 decided it");
  const centreOf = async (locator) => {
    const { x, y, width, height } = await locator.boundingBox();
    return [Math.round(x + width / 2), Math.round(y + height / 2)];
  };
  await expect(page.locator(".pointed")).toHaveCount(0);

  await card(page).getByText("Bxa4", { exact: true }).hover();

  const board = await page.locator(".game__position .board").boundingBox();
  const square = board.width / 8;
  const [x, y] = await centreOf(page.locator(".pointed"));
  expect(Math.floor((x - board.x) / square)).toEqual(0);
  expect(Math.floor((y - board.y) / square)).toEqual(4);
  await page.getByRole("heading", { level: 1 }).hover();
  await expect(page.locator(".pointed")).toHaveCount(0);
});

for (const [id, corner] of [
  ["chesscom-031", "a1"],
  ["chesscom-014", "h8"],
]) {
  test(`labels the board from the player's side in ${id}`, async ({ page }) => {
    const game = gameCalled(id);
    expect(game.side).toEqual(corner === "a1" ? "white" : "black");
    await page.goto(addressOf(game));

    await expect(page.locator(".game .board__files")).toHaveText(corner === "a1" ? "abcdefgh" : "hgfedcba");
    await expect(page.locator(".game .board__ranks")).toHaveText(corner === "a1" ? "87654321" : "12345678");
  });
}

test("steps through the game with the arrow keys and the move list", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  const current = page.locator(".move-list [aria-current]");
  await expect(current).toHaveText("Nb5");

  await page.keyboard.press("ArrowLeft");
  await expect(current).toHaveText("Nf6");
  await page.keyboard.press("Home");
  await expect(current).toHaveCount(0);
  await page.keyboard.press("End");
  await expect(page.locator(".chances b")).toContainText("20…");
  await expect(page.getByRole("button", { name: /13\.Qa4/ })).toBeVisible();
  await page.locator(".move-list").getByRole("button", { name: "Qa4", exact: true }).click();

  await expect(heading(page)).toHaveText("13.Qa4");
});

test("asks the engine only once for the same game", async ({ page }) => {
  const game = gameCalled("chesscom-003");
  await page.goto(addressOf(game));
  await expect(page.getByRole("heading", { name: "Next time" })).toBeVisible();
  await expect(page.getByText("Working out why")).toHaveCount(0);
  const engines = [];
  page.on("worker", (worker) => engines.push(worker.url()));

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You missed a free rook");

  expect(engines).toEqual([]);
});

test("says when a game is too short", async ({ page }) => {
  await page.goto(addressOf(gameCalled("lichess-193")));

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Too short to learn from");
});

const overflowing = (page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll("main *")]
      .filter(({ scrollWidth, clientWidth }) => clientWidth > 0 && scrollWidth > clientWidth + 1)
      .map(({ tagName, className }) => `${tagName} ${className}`),
  );

for (const id of ["chesscom-031", "chesscom-047", "chesscom-062", "lichess-113"]) {
  test(`fits ${id} at every width, in both languages`, async ({ page }) => {
    await page.goto(addressOf(gameCalled(id)));
    await expect(page.locator(".advice")).toBeVisible();
    await expect(page.locator(".moments__note")).toHaveCount(0);

    for (const lang of ["en", "ru"]) {
      await page.goto(addressOf(gameCalled(id), { lang }));
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator(".advice")).toBeVisible();
      for (const width of [320, 390, 768, 900, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await overflowing(page), `${lang} at ${width}`).toEqual([]);
      }
    }
  });
}

test("uses the board colours on the card's link, and remembers them for that site", async ({ page }) => {
  const colourOf = (name) =>
    page
      .locator(".board")
      .first()
      .evaluate((board, property) => getComputedStyle(board).getPropertyValue(property), name);
  await page.goto(`${addressOf(gameCalled("lichess-113"))}&board=d9e0e6-315991`);
  await expect(heading(page)).toBeVisible();
  expect([await colourOf("--square"), await colourOf("--square-dark")]).toEqual(["#d9e0e6", "#315991"]);

  await page.goto(addressOf(gameCalled("lichess-204")));
  await expect(heading(page)).toBeVisible();
  expect(await colourOf("--square-dark")).toEqual("#315991");

  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(heading(page)).toBeVisible();
  expect(await colourOf("--square-dark")).toEqual("#739552");
});

const WHAT_IF = /^What if 52….?Bxb6\?$/;

test("answers the capture that looks good against a better move", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-054")));
  await expect(page.locator(".advice")).toBeVisible();
  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(heading(page)).toHaveText("52.cxb6");

  await page.getByRole("button", { name: WHAT_IF }).click();

  await expect(heading(page)).toHaveText(WHAT_IF);
  await expect(card(page)).toContainText(/Your answer is 53\.\S+\. The engine’s line: 52\.cxb6 Bxb6 53\./);
  await expect(page.getByRole("button", { name: /^What if/ })).toHaveCount(0);
});

test("shows who is ahead in material, move by move", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(page.locator(".advice")).toBeVisible();
  const [theirs, yours] = [page.locator(".player").first(), page.locator(".player").last()];

  await page.getByRole("button", { name: "First move" }).click();
  await expect(page.locator(".player__material")).toHaveCount(0);

  await page.getByRole("button", { name: "Last move" }).click();
  await expect(theirs.locator(".player__material")).toContainText("+");
  await expect(yours.locator(".player__material b")).toHaveCount(0);
});

test("says when it's your turn on the board, and marks a wrong and a right move", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
  const board = page.locator(".game__position .board");
  await expect(board).toHaveClass(/board--your-turn/);
  await expect(card(page)).toContainText("Your turn");
  await expect(card(page)).toContainText("Make your move on the board.");
  await expect(board.locator(".board__prompt")).toHaveText("White to playFind the mate");
  await expect(board.locator(".board__prompt")).toHaveCSS("pointer-events", "none");

  await board.click({ position: { x: 5, y: 5 } });
  await expect(board.locator(".board__prompt")).toHaveCount(0);
  await board.click({ position: { x: 5, y: 5 } });
  await expect(board.locator(".board__prompt")).toHaveCount(0);

  const pick = (square) => board.getByRole("button", { name: new RegExp(`^${square}\\b`) }).press("Enter");
  await pick("e5");
  await pick("g5");
  await expect(board.locator(".verdict--bad")).toBeVisible();
  await expect(card(page).locator(".mark--bad")).toBeVisible();
  await expect(board).not.toHaveClass(/board--your-turn/);

  await page.getByRole("button", { name: "Take it back" }).click();
  await expect(board).toHaveClass(/board--your-turn/);
  await pick("e5");
  await pick("d5");
  await expect(board.locator(".verdict--good")).toBeVisible();
  await expect(heading(page)).toHaveText("Checkmate");

  await page.getByRole("button", { name: "Back to the game" }).click();
  await expect(board).not.toHaveClass(/board--your-turn/);
});

test("goes through what the game has to teach, the biggest first, before leaving it", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(page.locator(".advice")).toBeVisible();
  await expect(page.getByText("Working out why")).toHaveCount(0);
  await page.getByRole("button", { name: "Show a better move" }).click();
  await expect(heading(page)).toHaveText("14.Qxc2");

  const visited = [];
  const onward = card(page).getByRole("button", { name: /^Next: move/ });
  while ((await onward.count()) > 0) {
    await onward.click();
    visited.push(await heading(page).textContent());
    await card(page)
      .getByRole("button", { name: /^Show (?:a better|the) move$/ })
      .click();
  }

  expect(visited[0]).toBe("13.Qa4");
  expect(visited).not.toContain("13…\u2060Nf6");
  expect(new Set(visited).size).toEqual(visited.length);
  expect(visited.length).toBeGreaterThan(1);
});
