import { expect, test } from "@playwright/test";
import { addressOf, gameCalled } from "./fixtures.js";

const json = (body, status = 200) => ({
  status,
  body: typeof body === "string" ? body : JSON.stringify(body),
  headers: { "access-control-allow-origin": "*" },
});

const toPgn = ({ moves }) =>
  `[Event "Live Chess"]\n\n${moves
    .map(
      ({ san, clock, ply }) =>
        `${ply % 2 === 0 ? `${ply / 2 + 1}.` : `${(ply + 1) / 2}...`} ${san} {[%clk 0:00:${clock}]}`,
    )
    .join(" ")} 0-1`;

test("lists a player's games from both sites", async ({ page }) => {
  const game = gameCalled("chesscom-031");
  const player = (username, rating, result) => ({ username, rating, result });
  await page.route("https://api.chess.com/**", (route) =>
    route.fulfill(
      route.request().url().endsWith("/archives")
        ? json({ archives: ["https://api.chess.com/pub/player/somebody/games/2026/12"] })
        : json({
            games: [
              {
                url: "https://www.chess.com/game/live/1",
                rules: "chess",
                time_class: "blitz",
                time_control: "180",
                rated: true,
                end_time: 1_797_000_000,
                white: player("Somebody", 1052, "resigned"),
                black: player("Opponent", 1064, "win"),
                pgn: toPgn(game),
              },
            ],
          }),
    ),
  );
  await page.route("https://lichess.org/**", (route) => route.fulfill(json("", 429)));

  await page.goto("/?lang=en");
  await page.getByLabel("Chess.com username").fill("somebody");
  await page.getByLabel("Lichess username").fill("somebody");
  await page.getByRole("button", { name: "Show my games" }).click();

  await expect(page.getByText("Too many requests")).toBeVisible();
  const row = page.getByRole("link", { name: /Lost Opponent \(1064\)/ });
  await expect(row).toContainText("Winning twice, then lost");
  await row.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
});

test("opens an example from the home page", async ({ page }) => {
  await page.goto("/?lang=en");

  await page.getByRole("link", { name: /14\.Nb5/ }).click();

  await expect(page.getByText("Example game.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
});

test("refuses a game that isn't finished", async ({ page }) => {
  await page.route("https://lichess.org/**", (route) => route.fulfill(json({ id: "abcd1234", status: "started" })));

  await page.goto("/lichess/abcd1234?lang=en");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This game isn’t over yet");
});

test("says so when Chess.com hasn't published a game yet", async ({ page }) => {
  await page.route("https://api.chess.com/**", (route) => route.fulfill(json({ archives: [] })));

  await page.goto("/chesscom/123?as=somebody&lang=en");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chess.com hasn’t shared this game yet");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("says so when the engine can't start", async ({ page }) => {
  await page.route("**/engine/*.js", (route) => route.abort());

  await page.goto(addressOf(gameCalled("chesscom-031")));

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The engine couldn’t start");
});

test("names the engine's licence and source, and changes language", async ({ page }) => {
  await page.goto("/about?lang=");
  await expect(page.getByRole("link", { name: "Source code" })).toBeVisible();
  const licence = await page.request.get(await page.getByRole("link", { name: "Licence" }).getAttribute("href"));
  expect(await licence.text()).toContain("GNU GENERAL PUBLIC LICENSE");

  await page.getByRole("button", { name: "Русский" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("О сайте");
});

test("runs under the hosted site's security policy", async ({ page }) => {
  const blocked = [];
  page.on("console", (message) => message.text().includes("Content Security Policy") && blocked.push(message.text()));
  page.on("pageerror", (error) => blocked.push(error.message));

  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
  await page.getByRole("button", { name: "Try move 14 again" }).click();

  expect(blocked).toEqual([]);
});

test("leaves the trial's extras out of the real build", async ({ page }) => {
  await page.goto("/situations?lang=en");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("See where your games turned");
  await expect(page.getByRole("link", { name: "Every situation" })).toHaveCount(0);
});
