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

async function showChesscomGames(page, ids, endedAt = (i) => 1_797_000_000 - i * 3600) {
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
      end_time: endedAt(i),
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

const LISTED = ["chesscom-031", "chesscom-037", "chesscom-014", "chesscom-047", "chesscom-003", "chesscom-047"];
const rows = (page) => page.locator(".game-row");

const status = (page) => page.locator(".reading-status");
const everythingRead = (page) => expect(status(page)).toHaveCount(0, { timeout: 60_000 });

test("lists a player's games from both sites, and opens one", async ({ page }) => {
  await showGames(page, LISTED);

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(rows(page).first()).toContainText("Resigned");
  await expect(rows(page).first()).toContainText("vs Opponent0 (1064)");

  await rows(page).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
});

test("reads the games quietly in the background, and shows what lost games have in common", async ({ page }) => {
  await showGames(page, LISTED);
  await expect(status(page)).toContainText(/Reading your games in the background: \d of 6/);
  await expect.poll(() => page.workers().length).toBeGreaterThan(0);
  expect(page.workers().length).toBeLessThanOrEqual(2);

  const clock = page.getByRole("button", { name: /Lost on the clock, not on the board/ });
  await clock.click();
  await expect(clock).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("Winning, but out of time");
  await clock.click();
  await page.getByRole("button", { name: "Most to learn" }).click();
  await expect(rows(page).first()).toContainText(/Winning/);

  await everythingRead(page);
  expect(page.workers()).toHaveLength(0);
});

test("stops reading at once when paused, and stays paused until told to go on", async ({ page }) => {
  await showGames(page, LISTED);
  await expect.poll(() => page.workers().length).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(status(page)).toContainText(/Paused after \d of 6 games/);
  await expect.poll(() => page.workers().length).toEqual(0);
  await page.reload();
  await expect(status(page)).toContainText(/Paused after \d of 6 games/);
  expect(page.workers()).toHaveLength(0);

  await page.getByRole("button", { name: "Continue" }).click();
  await everythingRead(page);
});

test("shows the games and their patterns at once on the next visit, and reads nothing again", async ({ page }) => {
  await showGames(page, LISTED);
  await everythingRead(page);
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

test("opens a game that was already read without waiting", async ({ page }) => {
  await showGames(page, LISTED);
  await everythingRead(page);

  await rows(page).first().click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost", { timeout: 1_000 });
});

test("groups the games by time, and gets older ones when asked", async ({ page }) => {
  const daysAgo = (days) => Math.floor(Date.now() / 1000) - days * 86_400;
  const [today, longAgo] = [daysAgo(0), daysAgo(400)];
  await showChesscomGames(page, [...Array(30).fill("chesscom-003"), ...Array(4).fill("chesscom-047")], (i) =>
    i < 30 ? today - i : longAgo - i,
  );
  await page.addInitScript(() => {
    localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" }));
    localStorage.setItem("reading-paused", "true");
  });
  await page.goto("/games?lang=en");
  await expect(rows(page)).toHaveCount(30);
  const headings = page.locator(".games__group h2");
  expect(await headings.count()).toBeLessThanOrEqual(2);
  await expect(page.locator(".games__group-heading").first()).toContainText(/\d+ won, \d+ lost/);

  await page.getByRole("button", { name: "Show older games" }).click();

  await expect(rows(page)).toHaveCount(34);
  await expect(headings.last()).toHaveText(/^[A-Z][a-z]+ \d{4}$/);
  await expect(page.getByRole("button", { name: "Show older games" })).toHaveCount(0);
});

test("compares a game with the player's others, without a click", async ({ page }) => {
  await showChesscomGames(page, Array(10).fill("chesscom-003"));
  await page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
  await page.goto("/games?lang=en");
  await expect(rows(page)).toHaveCount(10);
  await everythingRead(page);

  await rows(page).first().click();

  await expect(page.locator(".compared")).toContainText(/You played at \d+%. You usually play at \d+%./);
  await expect(page.locator(".compared")).toContainText("From your last 9");
});

test("remembers whose card was opened, so their games are one click away", async ({ page }) => {
  const game = gameCalled("chesscom-003");
  await showChesscomGames(page, LISTED);
  await page.goto(`${addressOf(game)}&from=card`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You missed a free rook");

  await page.getByRole("link", { name: "Your games", exact: true }).click();

  await expect(rows(page)).toHaveCount(LISTED.length);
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
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("Lost on time");

  await rows(page).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning, but out of time");
  await expect(page.getByRole("link", { name: /^Next game/ })).toContainText("Winning, but out of time");
  await page.getByRole("link", { name: "All your games" }).click();
  await expect(rows(page)).toHaveCount(2);
});

test("keeps showing the saved games when a site can't be reached", async ({ page }) => {
  await showGames(page, LISTED);
  await expect(rows(page)).toHaveCount(LISTED.length);
  await page.route("https://api.chess.com/**", (route) => route.abort());

  await page.reload();

  await expect(page.locator(".notice")).toHaveCount(2);
  await expect(rows(page)).toHaveCount(LISTED.length);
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

  expect(await topOf(page.locator(".patterns"))).toEqual(outline[0]);
  expect(Math.abs((await topOf(rows(page))) - outline[1])).toBeLessThanOrEqual(1);
  release.resolve();
});

test("introduces the extension, and links to it and to the privacy page", async ({ page }) => {
  await page.goto("/?lang=en");

  await expect(page.getByRole("link", { name: "Get the Chrome extension" })).toHaveAttribute(
    "href",
    /^https:\/\/chromewebstore\.google\.com\/detail\/.+\/ldopalelffalhfdpfnljnepkglbocdgg$/,
  );
  const picture = page.getByRole("img", { name: /A game on Chess\.com with the extension/ });
  await picture.scrollIntoViewIfNeeded();
  await expect.poll(() => picture.evaluate(({ naturalWidth }) => naturalWidth)).toEqual(1280);
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await expect(page).toHaveTitle(/^Privacy · /);
});

test("has what search engines and link previews need", async ({ page }) => {
  const html = await (await page.request.get("/")).text();
  const contentOf = (name) => html.match(new RegExp(`(?:name|property)="${name}"\\s+content="([^"]+)"`))?.[1];

  for (const name of ["description", "og:title", "og:description", "og:image:alt"]) {
    expect(contentOf(name)?.length, name).toBeGreaterThan(20);
  }
  expect(contentOf("description").length).toBeLessThanOrEqual(160);
  const picture = await page.request.get(new URL(contentOf("og:image")).pathname);
  expect(picture.headers()["content-type"]).toEqual("image/png");
});

test("goes straight to the games of a player it knows", async ({ page }) => {
  await showGames(page, LISTED);
  await page.goto("/?lang=en");

  await expect(page.getByLabel("Chess.com username")).toHaveCount(0);
  await page.getByRole("button", { name: "Change usernames" }).click();
  await expect(page.getByLabel("Chess.com username")).toHaveValue("somebody");
  await page.goto("/?lang=en");
  await page.getByRole("main").getByRole("link", { name: "Show my games" }).click();
  await expect(rows(page)).toHaveCount(LISTED.length);
});

test("forgets everything when asked", async ({ page }) => {
  await showGames(page, LISTED);
  await everythingRead(page);
  await page.goto("/privacy?lang=en");

  await page.getByRole("button", { name: "Forget everything on this device" }).click();

  await expect(page.getByText("This browser has forgotten your usernames")).toBeVisible();
  await expect(page.getByRole("link", { name: "Your games" })).toHaveCount(0);
  await page.goto("/?lang=en");
  await expect(page.getByLabel("Chess.com username")).toHaveValue("");
  const kept = await page.evaluate(async () => ({
    storage: localStorage.length,
    databases: (await indexedDB.databases()).map(({ name }) => name),
  }));
  expect(kept).toEqual({ storage: 0, databases: [] });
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

test("offers another try when a site doesn't answer", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
  await page.route("https://api.chess.com/**", (route) => route.abort());
  await page.goto("/games?lang=en");
  await expect(page.locator(".notice")).toContainText("The site didn’t answer");

  await showChesscomGames(page, LISTED);
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(page.locator(".notice")).toHaveCount(0);
});

test("says which player wasn't found", async ({ page }) => {
  await page.route("https://api.chess.com/**", (route) => route.fulfill(json("", 404)));
  await page.goto("/?lang=en");
  await page.getByLabel("Chess.com username").fill("https://www.chess.com/member/smbody");
  await page.getByRole("button", { name: "Show my games" }).click();

  await expect(page.locator(".notice")).toContainText("No player called smbody.");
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
