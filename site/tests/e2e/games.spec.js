import { addressOf, card, expect, gameCalled, holdDownload, holdEngine, isExplained, test, title } from "./fixtures.js";
import {
  everythingRead,
  json,
  LISTED,
  rememberPlayer,
  rows,
  showChesscomGames,
  showGames,
  status,
} from "./player-games.js";
import { answerOnlyTheStory } from "./recorded-engine.js";

const boardsAsking = (page) => page.locator(".username__squares--asking");

test("lists a player's games, and opens one", async ({ page }) => {
  await showGames(page, LISTED);

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(rows(page).first()).toContainText("Resigned");
  await expect(rows(page).first()).toContainText("vs Opponent0 (1064)");

  await rows(page).first().click();
  await expect(title(page)).toHaveText("Winning twice, then lost");
});

test("says which games are being read and which are waiting, with the progress in a card", async ({ page }) => {
  const release = await holdEngine(page);
  await showGames(page, LISTED);

  await expect(rows(page).getByText("Analysing…")).not.toHaveCount(0);
  await expect(rows(page).getByText("Waiting", { exact: true })).not.toHaveCount(0);
  await expect(status(page)).toContainText("0 of 6 games analysed");
  for (const size of [
    { width: 1280, height: 720 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(size);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const [card, footer] = await Promise.all(
      [status(page), page.getByRole("contentinfo")].map((part) => part.boundingBox()),
    );
    expect(card.y).toBeGreaterThanOrEqual(footer.y + footer.height);
  }
  release();
  await everythingRead(page);
  await expect(page.locator(".game-row__status")).toHaveCount(0);
});

test("shows the games, their headlines and patterns at once on the next visit, and opens one without reading it again", async ({
  page,
}) => {
  await showGames(page, LISTED);
  await everythingRead(page);
  const headline = await rows(page).first().locator("b").first().textContent();
  const engines = [];
  page.on("worker", (worker) => engines.push(worker.url()));
  await holdEngine(page);
  const release = Promise.withResolvers();
  await page.route("https://api.chess.com/**", async (route) => {
    await release.promise;
    await route.fallback();
  });

  await page.reload();

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(boardsAsking(page)).toHaveCount(1);
  await expect(status(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Lost only on the clock/ })).toBeVisible();
  await expect(rows(page).first().locator("b").first()).toHaveText(headline);
  await expect(page.locator(".game-row__why:not(:empty)").first()).toBeVisible();
  release.resolve();
  await expect(boardsAsking(page)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(LISTED.length);
  expect(engines).toEqual([]);

  await rows(page).first().click();
  await expect(title(page)).toHaveText(headline);
});

test("keeps the story of a game that was left before the rest was explained, and opens on it", async ({ page }) => {
  const headline = "Winning twice, then lost";
  await answerOnlyTheStory(page, "chesscom-031");
  await showChesscomGames(page, ["chesscom-031"]);
  await rememberPlayer(page);
  await page.goto(addressOf({ ...gameCalled("chesscom-031"), id: "1" }));
  await expect(title(page)).toHaveText(headline);
  await expect(page.getByText("Working out why…")).toBeVisible();
  await page.route("**/engine/**", () => {});

  await page.getByRole("link", { name: "Your games", exact: true }).click();
  await expect(rows(page).first()).toContainText(headline);
  await page.reload();
  await expect(rows(page).first()).toContainText(headline);
  await page.evaluate(() => {
    window.titles = [];
    const observer = new MutationObserver(() => window.titles.push(document.querySelector("h1")?.textContent));
    observer.observe(document.body, { subtree: true, childList: true });
  });
  await rows(page).first().click();

  await expect(title(page)).toHaveText(headline);
  await expect(page.getByText("Working out why…")).toBeVisible();
  expect(await page.evaluate(() => window.titles)).not.toContain("Reading your game");
});

test("lists a game from the card in every tab until Chess.com does, and then only once", async ({ page }) => {
  const game = gameCalled("chesscom-033");
  const now = Date.now();
  const justPlayed = {
    ...game,
    id: "7",
    playedAt: now - 60_000,
    players: { you: { name: "Somebody", rating: 1052 }, opponent: { name: "Opponent6", rating: 1070 } },
  };
  const endedAt = (i) => now / 1000 - (i + 1) * 86_400;
  await showChesscomGames(page, ["chesscom-031", "chesscom-037"], { endedAt });
  await rememberPlayer(page);
  await page.goto("/games");
  await everythingRead(page);

  const other = await page.context().newPage();
  await showChesscomGames(other, ["chesscom-031", "chesscom-037"], { endedAt });
  await other.goto(`${addressOf(justPlayed)}&card=stockfish`);
  await isExplained(other);
  await other.getByRole("link", { name: "Your games", exact: true }).click();
  await expect(rows(other)).toHaveCount(3);
  await other.reload();
  await expect(rows(other).first()).toContainText("vs Opponent6 (1070)");

  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(rows(page).first()).toContainText("vs Opponent6 (1070)");

  await showChesscomGames(other, ["chesscom-031", "chesscom-037", "chesscom-033"], {
    endedAt: (i) => (i === 2 ? justPlayed.playedAt / 1000 : endedAt(i)),
    idOf: (i) => (i === 2 ? justPlayed.id : i + 1),
  });
  const listed = other.waitForResponse(/\/games\/\d{4}\/\d{2}$/);
  await other.reload();
  await listed;
  await expect(other.locator(".username__squares--asking")).toHaveCount(0);
  await expect(rows(other)).toHaveCount(3);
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
  await rememberPlayer(page);
  await page.goto("/games");
  await rows(page).first().click();
  await isExplained(page);

  await card(page).getByRole("button", { name: "Show a better move" }).click();
  const onward = card(page).getByRole("button", { name: /^Next: move/ });
  while ((await onward.count()) > 0) {
    await onward.click();
    await card(page)
      .getByRole("button", { name: /^Show (?:a better|the) move$/ })
      .click();
  }
  await expect(card(page).getByRole("button", { name: "Next game" })).toBeVisible();
  await page.goBack();

  await expect(rows(page).first().getByRole("img", { name: "Nothing left to look at" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Viewed" })).toHaveCount(0);
});

test("groups the games by time, and gets older ones when asked", async ({ page }) => {
  const daysAgo = (days) => Math.floor(Date.now() / 1000) - days * 86_400;
  const [today, longAgo] = [daysAgo(0), daysAgo(400)];
  await showChesscomGames(page, [...Array(30).fill("chesscom-003"), ...Array(4).fill("chesscom-047")], {
    endedAt: (i) => (i < 30 ? today - i : longAgo - i),
  });
  await rememberPlayer(page);
  await page.goto("/games");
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
  await rememberPlayer(page);
  await page.goto("/games");
  await expect(rows(page)).toHaveCount(10);
  await everythingRead(page);

  await rows(page).first().click();

  await expect(page.locator(".compared")).toContainText(
    /Your accuracy was \d+%. In your last 9 blitz games on Chess.com it was usually \d+%./,
  );
  await expect(page.locator(".compared").getByRole("heading")).toHaveText("A typical game for you");
  const topOf = async (selector) => (await page.locator(selector).boundingBox()).y;
  const tops = [await topOf(".moments"), await topOf(".compared"), await topOf(".move-list")];
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
});

test("offers to add the site that the player hasn't named", async ({ page }) => {
  await showChesscomGames(page, LISTED);
  await rememberPlayer(page);
  await page.goto("/games");

  await expect(page.locator(".username", { hasText: "Chess.com" })).toHaveText("Chess.com somebody");
  await expect(page.getByRole("link", { name: "Add your Chess.com games" })).toHaveCount(0);
  await page.getByRole("link", { name: "Add your Lichess games" }).click();

  await expect(page.getByLabel("Chess.com username")).toHaveValue("somebody");
  await expect(page.getByLabel("Lichess username")).toBeVisible();
});

test("remembers whose card was opened, so their games are one click away", async ({ page }) => {
  await showChesscomGames(page, LISTED);
  await page.goto(addressOf(gameCalled("chesscom-003"), { card: true }));
  await expect(title(page)).toHaveText("You missed a free rook");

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
  await page.getByLabel("Ended by").selectOption("time");
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("Lost on time");

  await rows(page).first().click();
  await expect(title(page)).toHaveText("Winning, but out of time");
  await expect(page.locator(".next-game .game-row")).toContainText("Winning, but out of time");
  const address = await page.locator(".next-game .game-row").getAttribute("href");
  await expect(page.getByRole("link", { name: "Next game" })).toHaveAttribute("href", address);
  await page.getByRole("link", { name: "All your games" }).click();
  await expect(rows(page)).toHaveCount(2);
});

function countSavedLists() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("games");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const store = opening.result.transaction("analyses").objectStore("analyses");
      const counting = store.count(IDBKeyRange.bound("games/", "games0"));
      counting.onsuccess = () => resolve(counting.result);
      opening.result.close();
    };
  });
}

test("keeps showing the saved games when a site can't be reached", async ({ page }) => {
  await showGames(page, LISTED);
  await expect.poll(() => page.evaluate(countSavedLists)).toBeGreaterThan(0);
  await page.route("https://api.chess.com/**", (route) => route.abort());

  await page.reload();

  await expect(page.locator(".notice")).toHaveCount(2);
  await expect(rows(page)).toHaveCount(LISTED.length);
});

test("offers another try when a site doesn't answer", async ({ page }) => {
  await rememberPlayer(page);
  await page.route("https://api.chess.com/**", (route) => route.abort());
  await page.goto("/games");
  await expect(page.locator(".notice")).toContainText("The site didn’t answer");

  await showChesscomGames(page, LISTED);
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect(page.locator(".notice")).toHaveCount(0);
});

test("lights the grey mistakes only while something is still coming", async ({ page }) => {
  const countLights = () =>
    page.evaluate(() => document.getAnimations().filter(({ animationName }) => animationName === "shine").length);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await showChesscomGames(page, LISTED);
  await rememberPlayer(page);
  const { drop } = await holdDownload(page);
  await page.goto("/games");
  await expect(rows(page)).toHaveCount(LISTED.length);
  await expect.poll(countLights).toBeGreaterThan(0);

  drop();
  await expect(status(page)).toContainText("Couldn’t download Stockfish");
  await expect(page.locator(".patterns .blank").first()).toBeVisible();
  await expect.poll(countLights).toBe(0);

  await holdDownload(page);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(countLights).toBeGreaterThan(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(countLights).toBe(0);
});

test("says which player wasn't found", async ({ page }) => {
  await page.route("https://api.chess.com/**", (route) => route.fulfill(json("", 404)));
  await page.goto("/");
  await page.getByLabel("Chess.com username").fill("https://www.chess.com/member/smbody");
  await page.getByRole("button", { name: "Show my games" }).click();

  await expect(page.locator(".notice")).toContainText("No player called smbody.");
  await page.getByRole("link", { name: "Change the username" }).click();
  await expect(page.getByLabel("Chess.com username")).toHaveValue("smbody");
});

test("introduces the extension, and asks only those who don't have it to get it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Get the Chrome extension" })).toHaveAttribute(
    "href",
    /^https:\/\/chromewebstore\.google\.com\/detail\/.+\/ldopalelffalhfdpfnljnepkglbocdgg$/,
  );
  const picture = page.getByRole("img", { name: /A game on Chess\.com with the extension/ });
  await picture.scrollIntoViewIfNeeded();
  await expect.poll(() => picture.evaluate(({ naturalWidth }) => naturalWidth)).toEqual(1280);
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(title(page)).toHaveText("Privacy");
  await expect(page).toHaveTitle(/^Privacy · /);

  await page.evaluate(() => localStorage.setItem("has-extension", "true"));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Know your next opponent, too" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get the Chrome extension" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Rate it in the Chrome Web Store" })).toHaveAttribute(
    "href",
    /\/reviews$/,
  );
});

test("opens an example from the home page, without Stockfish", async ({ page }) => {
  const engine = [];
  page.on("request", (request) => request.url().includes("/engine/") && engine.push(request.url()));
  await page.goto("/");

  await page.getByRole("link", { name: /14\.Nb5/ }).click();

  await expect(page.getByText("Example game.")).toBeVisible();
  await expect(title(page)).toHaveText("Winning twice, then lost");
  await isExplained(page);
  expect(engine).toEqual([]);
});

test("goes straight to the games of a player it knows", async ({ page }) => {
  await showGames(page, LISTED);
  await page.goto("/");

  await expect(page.getByLabel("Chess.com username")).toHaveCount(0);
  await page.getByRole("button", { name: "Change usernames" }).click();
  await expect(page.getByLabel("Chess.com username")).toHaveValue("somebody");
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Show my games" }).click();
  await expect(rows(page)).toHaveCount(LISTED.length);
});

test("shows a returning player their own games on the home page, instead of the examples", async ({ page }) => {
  await showGames(page, ["chesscom-031", "chesscom-011", "chesscom-061", "chesscom-076", "chesscom-047"]);
  await everythingRead(page);
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).hostname));

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Worth a look from your games" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Or open an example" })).toHaveCount(0);
  await expect(page.locator(".example")).toHaveCount(3);
  expect(new Set(requests)).toEqual(new Set(["localhost"]));
  const headline = await page.locator(".example b").first().textContent();
  await page.locator(".example").first().click();
  await expect(title(page)).toHaveText(headline);
  await expect(page.getByText("Example game.")).toHaveCount(0);
});

test("forgets everything when asked, apart from not counting the visits", async ({ page }) => {
  await showGames(page, LISTED);
  await everythingRead(page);
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Don’t count my visits" }).click();
  await expect(page.getByText("This browser isn’t counted.")).toBeVisible();

  await page.getByRole("button", { name: "Forget everything on this device" }).click();
  await page.getByRole("button", { name: "Forget everything", exact: true }).click();

  await expect(page.getByText("This browser has forgotten your usernames")).toBeVisible();
  await expect(page.getByRole("link", { name: "Your games" })).toHaveCount(0);
  const kept = await page.evaluate(async () => ({
    storage: { ...localStorage, ...sessionStorage },
    databases: (await indexedDB.databases()).map(({ name }) => name),
  }));
  expect(kept).toEqual({ storage: { uncounted: "true", usage: "{}" }, databases: [] });
  await page.goto("/");
  await expect(page.getByLabel("Chess.com username")).toHaveValue("");
});

test.describe("for a browser in Russian", () => {
  test.use({ locale: "ru-RU" });

  test("is in Russian, and offers the way back from English", async ({ page }) => {
    await page.goto("/about");
    await expect(title(page)).toHaveText("О сайте");

    await page.evaluate(() => localStorage.setItem("language", "en"));
    await page.reload();
    await expect(title(page)).toHaveText("About");
    await expect(page.getByRole("button", { name: "Русский" })).toBeVisible();
  });
});
