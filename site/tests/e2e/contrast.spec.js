import { AxeBuilder } from "@axe-core/playwright";
import {
  addressOf,
  card,
  expect,
  gameCalled,
  heading,
  holdEngine,
  isExplained,
  playOn,
  showMoves,
  test,
} from "./fixtures.js";
import {
  BEHIND_ON_THE_CLOCK,
  everythingRead,
  json,
  LISTED,
  rememberPlayer,
  rows,
  showChesscomGames,
  showGames,
} from "./player-games.js";

const UNMEASURABLE = [".blank", ".button--blank", ".board__labels", ".reading-status"];
const ONLY_CONTRAST = {
  runOnly: ["color-contrast"],
  checks: { "color-contrast": { options: { ignorePseudo: true } } },
};

async function isReadable(page) {
  const axe = new AxeBuilder({ page }).options(ONLY_CONTRAST);
  UNMEASURABLE.forEach((selector) => axe.exclude(selector));
  const { violations, incomplete, passes } = await axe.analyze();
  const problems = [...violations, ...incomplete].flatMap(({ nodes }) =>
    nodes.map(({ target, any }) => `${target.join(" ")}: ${any[0].message}`),
  );
  expect(problems).toEqual([]);
  expect(passes).not.toHaveLength(0);
}

async function holdPrompt(page) {
  await page.locator(".board__prompt").evaluate((prompt) => {
    const [animation] = prompt.getAnimations();
    animation.pause();
    animation.currentTime = animation.effect.getTiming().duration / 2;
  });
  await expect(page.locator(".board__prompt")).toHaveCSS("opacity", "1");
}

for (const colorScheme of ["light", "dark"]) {
  test.describe(`in ${colorScheme} mode, text is readable`, () => {
    test.use({ colorScheme });

    test("on the home, about and privacy pages", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator(".example")).toHaveCount(3);
      await isReadable(page);
      await page.goto("/about");
      await isReadable(page);
      await page.goto("/privacy");
      await page.getByRole("button", { name: "Don’t count my visits" }).click();
      await isReadable(page);
    });

    test("in the list of games, while it's read, filtered and viewed", async ({ page }) => {
      const release = await holdEngine(page);
      await showGames(page, LISTED);
      await expect(rows(page).getByText("Waiting", { exact: true })).not.toHaveCount(0);
      await page.mouse.move(0, 0);
      await isReadable(page);
      await rows(page)
        .filter({ hasText: "Waiting" })
        .first()
        .hover({ position: { x: 20, y: 20 } });
      await isReadable(page);

      release();
      await everythingRead(page);
      await rows(page).filter({ hasText: "Won by" }).hover();
      await isReadable(page);

      await page.locator(".pattern").first().click();
      await rows(page).first().click();
      await isExplained(page);
      await isReadable(page);
      await page.goBack();
      await expect(page.locator(".game-row--viewed")).toHaveCount(1);
      await isReadable(page);
    });

    test("when a player isn't found", async ({ page }) => {
      await page.route("https://api.chess.com/**", (route) => route.fulfill(json("", 404)));
      await rememberPlayer(page);
      await page.goto("/games");
      await expect(page.locator(".notice")).toBeVisible();
      await isReadable(page);
    });

    test("on a game, from reading it to a better move", async ({ page }) => {
      const release = await holdEngine(page);
      await page.goto(addressOf(gameCalled("chesscom-031")));
      await expect(page.getByRole("progressbar")).toBeVisible();
      await isReadable(page);
      release();
      await isExplained(page);
      await isReadable(page);

      await page.getByRole("button", { name: "No", exact: true }).click();
      await page.getByRole("checkbox").first().check();
      await isReadable(page);
      for (const move of [/9…\S*Bxc2/, /13\.Qa4/]) {
        await page.locator(".moment").filter({ hasText: move }).click();
        await isReadable(page);
      }
      await card(page).getByRole("button", { name: "Show a better move" }).click();
      await isReadable(page);
    });

    test("on a move that's tried, and in a note after an answer", async ({ page }) => {
      await page.route("**/report", (route) => route.fulfill({ status: 204 }));
      await page.goto(addressOf(gameCalled("chesscom-031")));
      await isExplained(page);
      await page.getByRole("button", { name: "Yes", exact: true }).click();
      await isReadable(page);
      await page.getByRole("button", { name: "Add a note" }).click();
      await isReadable(page);

      await playOn(page.locator(".game__position .board"))("a4", "a7");
      await expect(heading(page)).toHaveText("Qxa7+ isn’t best");
      await isReadable(page);
      await page.getByRole("button", { name: "See what follows" }).click();
      await expect(card(page)).toContainText("The engine expects");
      await isReadable(page);
    });

    test("compared with the player's level", async ({ page }) => {
      await showChesscomGames(page, BEHIND_ON_THE_CLOCK);
      await rememberPlayer(page);
      await page.goto("/games");
      await everythingRead(page);
      const fact = page.getByRole("button", { name: /^Behind on the clock/ });
      await expect(fact).toBeVisible();
      await isReadable(page);
      await fact.click();
      await isReadable(page);
    });

    test("beside the player's other games", async ({ page }) => {
      await showChesscomGames(page, Array(10).fill("chesscom-003"));
      await rememberPlayer(page);
      await page.goto("/games");
      await expect(rows(page)).toHaveCount(10);
      await everythingRead(page);
      await rows(page).first().click();
      await expect(page.locator(".compared")).toBeVisible();
      await showMoves(page);
      await isReadable(page);
    });

    test("on the board, and after a wrong and a right move", async ({ page }) => {
      await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
      await holdPrompt(page);
      await isReadable(page);

      const board = page.locator(".game__position .board");
      const play = playOn(board);
      await board.click({ position: { x: 5, y: 5 } });
      await play("e5", "g5");
      await expect(board.locator(".verdict--bad")).toBeVisible();
      await isReadable(page);
      await page.getByRole("button", { name: "Previous move" }).click();
      await play("e5", "d5");
      await expect(board.locator(".verdict--good")).toBeVisible();
      await isReadable(page);
    });

    test("while replaying mistakes, and in the summary", async ({ page }) => {
      await showGames(page, ["chesscom-031"]);
      await everythingRead(page);
      await page.getByRole("link", { name: "Replay your mistakes" }).click();
      await page.getByRole("button", { name: "Show me" }).click();
      await isReadable(page);
      await page.getByRole("button", { name: "a4, queen, White" }).click();
      await page.getByRole("button", { name: "c2, bishop, Black" }).click();
      await isReadable(page);
      await page.getByRole("button", { name: "See how you did" }).click();
      await expect(rows(page)).toHaveCount(1);
      await isReadable(page);
    });
  });
}
