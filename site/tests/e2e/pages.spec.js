import { createHash } from "node:crypto";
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

const ENDINGS = { checkmate: "checkmated", resignation: "resigned", time: "timeout" };

async function showChesscomGames(page, ids) {
  const games = ids.map((id, i) => {
    const game = gameCalled(id);
    const yours = game.result === "won" ? "win" : ENDINGS[game.ending];
    const theirs = game.result === "won" ? ENDINGS[game.ending] : "win";
    const player = (username, rating, result) => ({ username, rating, result });
    const you = player("Somebody", 1052, yours);
    const them = player(`Opponent${i}`, 1064 + i, theirs);
    return {
      url: `https://www.chess.com/game/live/${i + 1}`,
      rules: "chess",
      time_class: "blitz",
      time_control: "180",
      rated: true,
      end_time: 1_797_000_000 - i * 3600,
      white: game.side === "white" ? you : them,
      black: game.side === "white" ? them : you,
      pgn: toPgn(game),
    };
  });
  await page.route("https://api.chess.com/**", (route) =>
    route.fulfill(
      route.request().url().endsWith("/archives")
        ? json({ archives: ["https://api.chess.com/pub/player/somebody/games/2026/12"] })
        : json({ games: games.toReversed() }),
    ),
  );
}

async function showGames(page, ids) {
  await showChesscomGames(page, ids);
  await page.route("https://lichess.org/**", (route) => route.fulfill(json("", 429)));

  await page.goto("/?lang=en");
  await page.getByLabel("Chess.com username").fill("somebody");
  await page.getByLabel("Lichess username").fill("somebody");
  await page.getByRole("button", { name: "Show my games" }).click();
  await expect(page.getByText("Too many requests")).toBeVisible();
}

const LISTED = ["chesscom-031", "chesscom-037", "chesscom-014", "chesscom-047", "chesscom-003"];
const rows = (page) => page.locator(".game-row");

test("lists a player's games from both sites, without analysing any", async ({ page }) => {
  const engines = [];
  page.on("worker", (worker) => engines.push(worker.url()));
  await showGames(page, LISTED);

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(rows(page).first()).toContainText("Resigned");
  await expect(rows(page).first()).toContainText("Opponent0 (1064)");
  expect(engines).toEqual([]);

  await rows(page).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
});

test("filters the games, and keeps the filters on the way back", async ({ page }) => {
  await showGames(page, LISTED);
  const result = page.getByRole("group", { name: "Result" });
  const lost = result.getByRole("button", { name: /^Lost/ });
  const count = Number(await lost.locator("small").textContent());
  expect(count).toBeLessThan(LISTED.length);

  await lost.click();
  await expect(rows(page)).toHaveCount(count);
  await page.getByRole("group", { name: "Ended by" }).getByRole("button", { name: /^Time/ }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Lost on time");

  await rows(page).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning, but out of time");
  await page.goBack();
  await expect(rows(page)).toHaveCount(1);
});

test("finds what lost games have in common, only when asked", async ({ page }) => {
  const engines = [];
  page.on("worker", (worker) => engines.push(worker.url()));
  await showGames(page, LISTED);
  await expect(page.getByRole("heading", { name: "What keeps costing you games" })).toBeVisible();
  expect(engines).toEqual([]);

  await page.getByRole("button", { name: "Find my patterns" }).click();
  await expect(page.getByText(/Reading game \d of \d/)).toBeVisible();
  await expect(page.getByText(/Reading game/)).toHaveCount(0, { timeout: 60_000 });

  const clock = page.getByRole("button", { name: /Lost on the clock, not on the board/ });
  await clock.click();
  await expect(clock).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("Winning, but out of time");
  await clock.click();

  await page.getByRole("button", { name: "Most to learn" }).click();
  await expect(rows(page).first()).toContainText(/Winning/);
});

test("shows the games and their patterns at once on the next visit, and reads nothing again", async ({ page }) => {
  await showGames(page, LISTED);
  await page.getByRole("button", { name: "Find my patterns" }).click();
  await expect(page.getByText(/Reading game \d/)).toBeVisible();
  await expect(page.getByText(/Reading game \d/)).toHaveCount(0, { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
  const engines = [];
  page.on("worker", (worker) => engines.push(worker.url()));
  const release = Promise.withResolvers();
  await page.route("https://api.chess.com/**", async (route) => {
    await release.promise;
    await route.fallback();
  });

  await page.reload();

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(page.getByText("Checking for new games…")).toBeVisible();
  await expect(page.getByRole("button", { name: /Lost on the clock, not on the board/ })).toBeVisible();
  release.resolve();
  await expect(page.getByText("Checking for new games…")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(LISTED.length);
  expect(engines).toEqual([]);
});

test("opens a game that was already looked through without waiting", async ({ page }) => {
  await showGames(page, LISTED);
  await page.getByRole("button", { name: "Find my patterns" }).click();
  await expect(page.getByText(/Reading game \d/)).toBeVisible();
  await expect(page.getByText(/Reading game \d/)).toHaveCount(0, { timeout: 60_000 });

  await rows(page).first().click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost", { timeout: 1_000 });
});

test("keeps showing the saved games when a site can't be reached", async ({ page }) => {
  await showGames(page, LISTED);
  await expect(rows(page)).toHaveCount(LISTED.length);
  await page.route("https://api.chess.com/**", (route) => route.abort());

  await page.reload();

  await expect(page.getByText("Checking for new games…")).toHaveCount(0);
  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(page.locator(".notice")).toHaveCount(2);
});

test("shows an outline while the games load, with the rows where they'll be", async ({ page }) => {
  const release = Promise.withResolvers();
  await page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
  await page.route("https://api.chess.com/**", async (route) => {
    await release.promise;
    await route.fallback();
  });
  await page.goto("/games?lang=en");
  await expect(page.getByRole("status")).toHaveText("Reading your games…");
  const topOf = async (locator) => Math.round((await locator.first().boundingBox()).y);
  const outline = [await topOf(page.locator(".patterns")), await topOf(rows(page))];

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await showChesscomGames(page, LISTED);
  await page.reload();
  await expect(rows(page).first()).toContainText("Opponent0");

  expect([await topOf(page.locator(".patterns")), await topOf(rows(page))]).toEqual(outline);
  release.resolve();
});

test("stops looking through the games at once", async ({ page }) => {
  await showGames(page, LISTED);
  await page.getByRole("button", { name: "Find my patterns" }).click();
  await expect(page.getByText(/Reading game/)).toBeVisible();

  await page.getByRole("button", { name: "Stop" }).click();

  await expect(page.getByText(/Reading game/)).toHaveCount(0);
  await expect.poll(() => page.workers().length).toEqual(0);
  await expect(page.getByText("The engine couldn’t start")).toHaveCount(0);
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

test("names the engine's licence and source", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("link", { name: "Source code" })).toBeVisible();
  const licence = await page.request.get(await page.getByRole("link", { name: "Licence" }).getAttribute("href"));
  expect(await licence.text()).toContain("GNU GENERAL PUBLIC LICENSE");
});

test.describe("for a browser in English", () => {
  test.use({ locale: "en-GB" });

  test("is in English, without offering Russian", async ({ page }) => {
    await page.goto("/about");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About");
    await expect(page.getByRole("button", { name: "Русский" })).toHaveCount(0);
  });
});

test.describe("for a browser in Russian", () => {
  test.use({ locale: "ru-RU" });

  test("is in Russian, and offers the way back from English", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("О сайте");

    await page.goto("/about?lang=en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About");
    await expect(page.getByRole("button", { name: "Русский" })).toBeVisible();
  });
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

async function receiveReports(page, status = 204) {
  const reports = [];
  await page.route("**/report", async (route) => {
    const body = route.request().postData();
    const hash = createHash("sha256").update(body).digest("hex");
    expect(route.request().headers()["x-amz-content-sha256"]).toEqual(hash);
    reports.push(JSON.parse(body));
    await route.fulfill({ status });
  });
  return reports;
}

test("counts a visit from the card and how long the analysis took, without saying who or which game", async ({
  page,
}) => {
  const reports = await receiveReports(page);
  await page.goto(`${addressOf(gameCalled("chesscom-031"))}&card=stockfish`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
  await expect(page.getByText("Working out why")).toHaveCount(0);

  await expect.poll(() => reports).toHaveLength(2);
  expect(reports).toEqual([
    { type: "card", hasStockfish: true },
    { type: "analysis", ms: expect.any(Number) },
  ]);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
  await expect.poll(() => reports).toHaveLength(3);
  expect(reports[2]).toEqual({ type: "card", hasStockfish: true });
});

test("counts an analysis that failed", async ({ page }) => {
  const reports = await receiveReports(page);
  await page.route("**/engine/*.js", (route) => route.abort());

  await page.goto(addressOf(gameCalled("chesscom-031")));

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The engine couldn’t start");
  await expect.poll(() => reports).toEqual([{ type: "analysis", ms: null }]);
});

test("sends what wasn't useful about an explanation, and says when it can't", async ({ page }) => {
  const reports = await receiveReports(page, 500);
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");

  await page.getByRole("button", { name: "No", exact: true }).click();
  await page.getByLabel("Hard to follow").check();
  await page.getByLabel("Anything else? (optional)").fill("Which bishop?");
  await expect(page.getByText("but not your name")).toBeVisible();
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("alert")).toHaveText("That couldn’t be sent. Try again.");

  await page.unroute("**/report");
  reports.length = 0;
  const sent = await receiveReports(page);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thanks. This helps us improve it.")).toBeVisible();
  expect(sent).toEqual([
    {
      type: "feedback",
      isUseful: false,
      reasons: ["unclear"],
      note: "Which bishop?",
      kind: "ignoredThreat",
      position: gameCalled("chesscom-031").positions[26],
      move: "Nb5",
      language: "en",
      sentence: expect.stringContaining("taking your queen"),
    },
  ]);
});
