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
const everythingRead = (page) => expect(status(page)).toHaveCount(0);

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
  await expect(status(page)).toContainText(/Reading in the background: \d of 6/);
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
  await expect(page.locator(".game-row__why:not(:empty)")).toHaveCount(LISTED.length);
  await expect(page.locator(".game-row__chances .chart")).toHaveCount(LISTED.length);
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

test("uses the page's whole width for the list and the patterns", async ({ page }) => {
  await showGames(page, LISTED);
  const widthOf = async (selector) => Math.round((await page.locator(selector).first().boundingBox()).width);
  await expect(rows(page)).toHaveCount(LISTED.length);

  const width = await widthOf(".header");
  expect(await widthOf(".patterns")).toEqual(width);
  expect(await widthOf(".game-row")).toEqual(width);
});

test("forgets that a game came from the card, so that a copied link is just a game", async ({ page, context }) => {
  const reports = await receiveReports(page);
  await page.goto(`${addressOf(gameCalled("chesscom-031"), { card: true, move: 26 })}&card=stockfish`);
  await expect(page.locator(".advice")).toBeVisible();
  const link = page.url();
  expect(link).not.toMatch(/[&#](?:from|card|move)=/);

  await page.reload();
  await expect(page.locator(".advice")).toBeVisible();
  expect(reports.filter(({ type }) => type === "card")).toHaveLength(1);

  const friend = await context.browser().newContext({ baseURL: new URL(link).origin });
  const theirPage = await friend.newPage();
  await theirPage.goto(link);
  await expect(theirPage.locator(".advice")).toBeVisible();
  expect(await theirPage.evaluate(() => Object.keys(localStorage))).not.toContain("players");
  await friend.close();
});

test("shows saved games and what was found in them before the site answers", async ({ page }) => {
  await showChesscomGames(page, LISTED);
  await page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
  await page.goto("/games?lang=en");
  await expect(rows(page)).toHaveCount(LISTED.length);
  await everythingRead(page);
  const headline = await rows(page).first().locator("b").first().textContent();

  await page.route("https://api.chess.com/**", () => new Promise(() => {}));
  await page.reload();

  await expect(rows(page).first().locator("b").first()).toHaveText(headline);
  await expect(page.locator(".game-row__why:not(:empty)").first()).toBeVisible();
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
  await page.goto(addressOf(gameCalled("chesscom-062")));
  await expect.poll(() => page.evaluate(() => window.engines)).toBeGreaterThan(0);

  await page.evaluate(() => window.setVisibility("hidden"));
  expect(await page.evaluate(() => window.engines)).toBe(0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.engines)).toBe(0);

  await page.evaluate(() => window.setVisibility("visible"));
  await expect(page.locator(".advice")).toBeVisible();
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

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
});

test("says which games the player has viewed, and not which ones have been read", async ({ page }) => {
  await showGames(page, LISTED);
  await everythingRead(page);
  const eyes = page.getByRole("img", { name: "Viewed" });
  await expect(eyes).toHaveCount(0);

  await rows(page).first().click();
  await expect(page.getByRole("heading", { name: "How the game went" })).toBeVisible();
  await page.goBack();

  await expect(eyes).toHaveCount(1);
  await expect(rows(page).first().getByRole("img", { name: "Viewed" })).toBeVisible();
});

test("turns the eye into a check once a game has nothing left to teach", async ({ page }) => {
  await showChesscomGames(page, ["chesscom-031", "chesscom-037"]);
  await page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
  await page.goto("/games?lang=en");
  await rows(page).first().click();
  await expect(page.locator(".advice")).toBeVisible();
  await expect(page.getByText("Working out why")).toHaveCount(0);
  const card = page.locator(".card").first();

  await card.getByRole("button", { name: "Show a better move" }).click();
  const onward = card.getByRole("button", { name: /^Next: move/ });
  while ((await onward.count()) > 0) {
    await onward.click();
    await card.getByRole("button", { name: /^Show (?:a better|the) move$/ }).click();
  }
  await expect(card.getByRole("button", { name: "Next game" })).toBeVisible();
  await page.goBack();

  await expect(rows(page).first().getByRole("img", { name: "Nothing left to look at" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Viewed" })).toHaveCount(0);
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

  await expect(page.locator(".compared")).toContainText(/Your accuracy was \d+%. You usually play at \d+%./);
  await expect(page.locator(".compared").getByRole("heading")).toHaveText("A typical game for you");
  await expect(page.locator(".compared")).toContainText("From your last 9");
  const topOf = async (selector) => (await page.locator(selector).boundingBox()).y;
  const tops = [await topOf(".moments"), await topOf(".compared"), await topOf(".move-list")];
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
});

test("offers to add the site that the player hasn't named", async ({ page }) => {
  await showChesscomGames(page, LISTED);
  await page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
  await page.goto("/games?lang=en");

  await expect(page.locator(".player-pill", { hasText: "Chess.com" })).toHaveText("Chess.com somebody");
  await expect(page.getByRole("link", { name: "Add your Chess.com games" })).toHaveCount(0);
  await page.getByRole("link", { name: "Add your Lichess games" }).click();

  await expect(page.getByLabel("Chess.com username")).toHaveValue("somebody");
  await expect(page.getByLabel("Lichess username")).toBeVisible();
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
  await expect(page.locator(".next-game .game-row")).toContainText("Winning, but out of time");
  const address = await page.locator(".next-game .game-row").getAttribute("href");
  await expect(page.getByRole("link", { name: "Next game" })).toHaveAttribute("href", address);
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
  const kept = await page.evaluate(async () => ({
    storage: localStorage.length + sessionStorage.length,
    databases: (await indexedDB.databases()).map(({ name }) => name),
  }));
  expect(kept).toEqual({ storage: 0, databases: [] });
  await page.goto("/?lang=en");
  await expect(page.getByLabel("Chess.com username")).toHaveValue("");
});

test("draws the home page's boards with equal squares", async ({ page }) => {
  await page.goto("/?lang=en");
  await expect(page.locator(".example")).toHaveCount(3);

  const uneven = await page.locator(".home .board").evaluateAll((boards) =>
    boards.filter((board) => {
      const heights = Array.from(board.querySelectorAll(".square"), (square) => square.getBoundingClientRect().height);
      return Math.max(...heights) - Math.min(...heights) > 0.5;
    }),
  );

  expect(uneven).toHaveLength(0);
});

test("still introduces the extension to somebody who has it, without asking them to get it", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("has-extension", "true"));
  await page.goto("/?lang=en");

  await expect(page.getByRole("heading", { name: "Know your next opponent, too" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get the Chrome extension" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Rate it in the Chrome Web Store" })).toHaveAttribute(
    "href",
    /\/reviews$/,
  );
});

test("opens an example from the home page", async ({ page }) => {
  await page.goto("/?lang=en");

  await page.getByRole("link", { name: /14\.Nb5/ }).click();

  await expect(page.getByText("Example game.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
});

test("shows a returning player their own games on the home page, instead of the examples", async ({ page }) => {
  await showGames(page, ["chesscom-031", "chesscom-011", "chesscom-061", "chesscom-076", "chesscom-047"]);
  await everythingRead(page);
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).hostname));

  await page.goto("/?lang=en");

  await expect(page.getByRole("heading", { name: "Worth a look from your games" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Or open an example" })).toHaveCount(0);
  await expect(page.locator(".example")).toHaveCount(3);
  expect(new Set(requests)).toEqual(new Set(["localhost"]));
  const headline = await page.locator(".example b").first().textContent();
  await page.locator(".example").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(headline);
  await expect(page.getByText("Example game.")).toHaveCount(0);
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
  await page.getByRole("link", { name: "Change the username" }).click();
  await expect(page.getByLabel("Chess.com username")).toHaveValue("smbody");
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
  await page.getByRole("button", { name: "Try it yourself" }).click();

  expect(blocked).toEqual([]);
});

const USAGE = ["visit", "player", "use", "error"];

async function receiveReports(page, status = 204, types = ["card", "analysis", "feedback"]) {
  const reports = [];
  await page.route("**/report", async (route) => {
    const body = route.request().postData();
    const hash = createHash("sha256").update(body).digest("hex");
    expect(route.request().headers()["x-amz-content-sha256"]).toEqual(hash);
    const report = JSON.parse(body);
    if (types.includes(report.type)) reports.push(report);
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
  expect(reports).toHaveLength(2);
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

const PRACTICE = ["chesscom-031", "chesscom-014", "chesscom-003"];
const question = (page) => page.locator(".practice__progress span");
const solveFirst = async (page) => {
  await page.getByRole("button", { name: "a4, queen, White" }).click();
  await page.getByRole("button", { name: "c2, bishop, Black" }).click();
  await expect(page.locator(".card").getByRole("heading", { level: 2 })).toHaveText("Qxc2 works");
};

test("replays the player's own mistakes, says why each answer works, and sums up", async ({ page }) => {
  await showGames(page, PRACTICE);
  await everythingRead(page);
  await page.getByRole("link", { name: "Replay your mistakes" }).click();
  const card = page.locator(".card");
  await expect(question(page)).toHaveText("1 of 3");
  await expect(card).toContainText("They were already threatening Bxa4, taking your queen.");

  await solveFirst(page);
  await expect(card).toContainText("That takes their bishop. Bxa4 isn’t possible any more.");
  await expect(card).toContainText("Nb5 left you at 4%.");
  await expect(page.getByRole("heading", { name: "Next time" })).toBeVisible();
  await page.getByRole("button", { name: "Next one" }).click();

  await expect(question(page)).toHaveText("2 of 3");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(question(page)).toHaveText("3 of 3");
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(page.locator(".arrow--good")).toHaveCount(1);
  await page.getByRole("button", { name: /, queen, White/ }).click();
  await page.getByRole("button", { name: /^h8, rook/ }).click();
  await page.getByRole("button", { name: "See how you did" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You found 1 of 3");
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: "Found first time" })).toContainText("The move was Qxc2");
  await expect(rows(page).filter({ hasText: "To look at again" })).toHaveCount(2);
  await expect(page.getByText("come back tomorrow")).toBeVisible();
  await page.getByRole("button", { name: "Replay more" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("That’s all for today");
});

test("keeps a set of mistakes while the player looks at a game or reloads", async ({ page }) => {
  await showGames(page, PRACTICE);
  await everythingRead(page);
  await page.goto("/practice?lang=en");
  await solveFirst(page);

  await page.getByRole("link", { name: "See the whole game" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winning twice, then lost");
  await page.goBack();
  await expect(question(page)).toHaveText("2 of 3");
  await page.reload();
  await expect(question(page)).toHaveText("2 of 3");
});

test("starts replaying with the first position found, without waiting for the rest", async ({ page }) => {
  await showGames(page, [...PRACTICE, "chesscom-037", "chesscom-002", "chesscom-006", "chesscom-010"]);
  await page.goto("/practice?lang=en");

  await expect(page.locator(".card").getByRole("heading", { level: 2 })).toHaveText("What would you play?");
  expect(await status(page).count()).toEqual(0);
  await expect(question(page)).toHaveText("1 of 5");
});

test("offers to go on reading when that's what replaying needs", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("reading-paused", "true"));
  await showGames(page, PRACTICE);
  await expect(rows(page)).toHaveCount(3);
  await page.goto("/practice?lang=en");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reading your games is paused");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.locator(".card").getByRole("heading", { level: 2 })).toHaveText("What would you play?");
});

test("has nothing to replay without lost games", async ({ page }) => {
  await showGames(page, ["chesscom-037"]);
  await everythingRead(page);

  await page.goto("/practice?lang=en");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing to replay yet");
  await page.getByRole("link", { name: "All your games" }).click();
  await expect(rows(page)).toHaveCount(1);
});

test("counts visits, ratings and what's used, without saying who, and only once a day", async ({ page }) => {
  const reports = await receiveReports(page, 204, USAGE);
  const ofType = (wanted) => reports.filter(({ type }) => type === wanted);
  await page.clock.install();
  await page.goto(addressOf(gameCalled("chesscom-031"), { card: true, move: 26 }));
  await expect(page.locator(".advice")).toBeVisible();
  await page.getByRole("button", { name: "Show a better move" }).click();
  await page.clock.runFor(16_000);

  await expect.poll(() => ofType("use")).toHaveLength(1);
  expect(ofType("visit")).toEqual([
    {
      type: "visit",
      isNew: true,
      isFirstThisWeek: true,
      isFirstThisMonth: true,
      weeks: 0,
      from: "card",
      language: "en",
      isPhone: false,
      hasExtension: false,
      build: "local",
    },
  ]);
  expect(ofType("player")).toEqual([{ type: "player", site: "chesscom", rating: 1000, speed: "blitz" }]);
  expect(ofType("use")[0].counts).toMatchObject({ openGame: 1, showBetter: 1 });
  expect(ofType("use")[0].before).toMatchObject({ showBetter: 0 });
  expect(JSON.stringify(reports)).not.toMatch(/Opponent|chesscom-031|1064|1052/);

  await page.reload();
  await expect(page.locator(".advice")).toBeVisible();
  await page.getByRole("button", { name: "Show a better move" }).click();
  await page.clock.runFor(16_000);
  await expect.poll(() => ofType("use")).toHaveLength(2);
  expect(ofType("use")[1].before).toMatchObject({ showBetter: 1 });
  expect([ofType("visit").length, ofType("player").length]).toEqual([1, 1]);
});

test("counts whether a move was found first time, later, or only once it was shown", async ({ page }) => {
  const reports = await receiveReports(page, 204, ["use"]);
  await page.clock.install();
  await page.goto(addressOf(gameCalled("chesscom-037"), { card: true }));
  const board = page.locator(".game__position .board");
  const play = async (from, to) => {
    await board.getByRole("button", { name: new RegExp(`^${from}\\b`) }).press("Enter");
    await board.getByRole("button", { name: new RegExp(`^${to}\\b`) }).press("Enter");
  };

  await play("e5", "g5");
  await page.getByRole("button", { name: "Take it back" }).click();
  await play("e5", "d5");
  await expect(board.locator(".verdict--good")).toBeVisible();
  await page.clock.runFor(16_000);

  await expect.poll(() => reports).toHaveLength(1);
  expect(reports[0].counts).toMatchObject({ startTry: 1, miss: 1, solveLater: 1 });
  expect(reports[0].counts).not.toHaveProperty("solveFirst");

  await page.getByRole("button", { name: "Back to the game" }).click();
  await page.getByRole("button", { name: "Find the mate" }).click();
  await play("e5", "d5");
  await page.clock.runFor(16_000);
  await expect.poll(() => reports).toHaveLength(2);
  expect(reports[1].counts).toMatchObject({ startTry: 1, solveFirst: 1 });
});

test("counts nothing from a browser that asks not to be counted", async ({ page }) => {
  await page.goto("/privacy?lang=en");
  await page.getByRole("button", { name: "Don’t count my visits" }).click();
  await expect(page.getByText("This browser isn’t counted.")).toBeVisible();
  await page.getByRole("button", { name: "Forget everything on this device" }).click();
  await expect(page.getByText("Done. This browser has forgotten")).toBeVisible();
  const reports = await receiveReports(page, 204, [...USAGE, "card", "analysis"]);
  await page.clock.install();

  await page.goto(addressOf(gameCalled("chesscom-031"), { card: true, move: 26 }));
  await expect(page.locator(".advice")).toBeVisible();
  await page.getByRole("button", { name: "Show a better move" }).click();
  await page.clock.runFor(16_000);

  expect(reports).toEqual([]);
});

test("reports an error in our own code, without the address it happened at", async ({ page }) => {
  const reports = await receiveReports(page, 204, ["error"]);
  await page.goto("/?lang=en");
  await page.evaluate(() =>
    setTimeout(() => {
      throw new TypeError("Can't read https://chessgameinsights.com/lichess/abcd1234#you=Somebody of undefined");
    }),
  );

  await expect
    .poll(() => reports)
    .toEqual([{ type: "error", message: "TypeError: Can't read … of undefined", where: "home", build: "local" }]);
});
