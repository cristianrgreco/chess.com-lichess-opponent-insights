import { CHESSCOM_GAME_URL, expect, readJson, routeModifiedPage, test } from "./fixtures.js";

const OPPONENT_NAME = ".player-top [data-test-element='user-tagline-username']";
const OPPONENT_WITH_FLAG =
  /OpponentName<\/span>\s*<div class="cc-country-flag-component" data-user-block-part="flag"><\/div>/;

function withOpponentWithoutFlag(name) {
  return (html) => html.replace(OPPONENT_WITH_FLAG, `${name}</span>`);
}

const analytics = readJson("data", "chesscom-analytics.json");

test.beforeEach(({ api }) => {
  api.userAnalytics = { status: 200, body: analytics };
});

test("requests analytics for the opponent", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
  const [request] = api.requestsTo("/user-analytics");
  expect(request.params).toEqual({
    platform: "chesscom",
    username: "OpponentName",
    gameType: "blitz",
    colour: "white",
  });
  expect(request.headers.authorization).toBeUndefined();
});

test("starts when a game begins without the page reloading", async ({ page, api }) => {
  await page.goto("https://www.chess.com/play/online");
  await page.waitForTimeout(500);
  expect(api.requests).toHaveLength(0);

  await page.evaluate((url) => history.pushState({}, "", url), CHESSCOM_GAME_URL);

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
});

test("shows the insights panel", async ({ page }) => {
  await page.goto(CHESSCOM_GAME_URL);

  const panel = page.locator(".ca_chesscom");
  await expect(panel.locator(".ca_elo_range_current_value")).toHaveText("1128");
  await expect(panel.locator(".ca_puzzle_rating")).toHaveText("1739");
  await expect(panel.locator(".ca_win_streak_value")).toHaveText("-2");

  await panel.locator(".ca_chesscom__collapse").click();
  await expect(panel).toHaveClass(/ca_chesscom_invisible/);
  await panel.locator(".ca_chesscom__collapse").click();
  await expect(panel).not.toHaveClass(/ca_chesscom_invisible/);

  await expect(page).toHaveScreenshot("panel.png");
});

test("fits the number of games into the header without making the panel taller", async ({ page }) => {
  await page.goto(CHESSCOM_GAME_URL);

  const panel = page.locator(".ca_chesscom");
  const caption = panel.getByText("Based on 60 games");
  await expect(caption).toBeVisible();
  const captionBox = await caption.boundingBox();
  const titleBox = await panel.locator(".ca_chesscom__header-title").boundingBox();
  const summaryBox = await panel.locator(".ca_chesscom__summary").boundingBox();
  expect(captionBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
  expect(captionBox.y + captionBox.height).toBeLessThanOrEqual(summaryBox.y);
});

test("reloads analytics when a new game starts against another opponent", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);

  await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "AnotherOpponent"));

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(2);
  expect(api.requestsTo("/user-analytics")[1].params.username).toEqual("AnotherOpponent");
  await expect(page.locator(".ca_chesscom__header-title-opponent-name")).toHaveText("AnotherOpponent");
});

test("reloads analytics when the player elements are re-rendered for a new game", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);

  await page.locator(".player-top").evaluate((player) => {
    const newPlayer = player.cloneNode(true);
    newPlayer.querySelector("[data-test-element='user-tagline-username']").textContent = "AnotherOpponent";
    newPlayer.querySelector(".clock-top").classList.replace("clock-white", "clock-black");
    player.replaceWith(newPlayer);
  });

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(2);
  expect(api.requestsTo("/user-analytics")[1].params).toMatchObject({ username: "AnotherOpponent", colour: "black" });
});

test("waits while Chess.com is looking for an opponent, in any language", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", withOpponentWithoutFlag("Противник"));
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(1500);
  expect(api.requests).toHaveLength(0);

  await page.locator(".player-top .cc-user-block-component").evaluate((userBlock) => {
    userBlock.querySelector("[data-test-element='user-tagline-username']").textContent = "OpponentName";
    userBlock.insertAdjacentHTML(
      "beforeend",
      '<div class="cc-country-flag-component" data-user-block-part="flag"></div>',
    );
  });

  await expect.poll(() => api.requestsTo("/user-analytics")).toHaveLength(1);
  expect(api.requestsTo("/user-analytics")[0].params.username).toEqual("OpponentName");
});

test("does nothing against a guest", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", withOpponentWithoutFlag("Guest1498091042"));
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(2500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("stops showing the last opponent when the next one is a guest", async ({ page, api }) => {
  await page.goto(CHESSCOM_GAME_URL);
  await expect(page.locator(".ca_chesscom__header-title-opponent-name")).toHaveText("OpponentName");

  await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "Guest1498091042"));

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requestsTo("/user-analytics")).toHaveLength(1);
});

test("does nothing for daily games", async ({ page, api }) => {
  await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
    html.replace("game-time-blitz", "game-time-daily"),
  );
  await page.goto(CHESSCOM_GAME_URL);
  await page.waitForTimeout(2500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});

test("never shows the previous opponent's notes against a new opponent", async ({ page, api }) => {
  api.opponentNotes = { OpponentName: "Resigns early." };
  api.failOpponentNotesFor.add("AnotherOpponent");
  await page.goto(CHESSCOM_GAME_URL);
  const notes = page.locator(".ca_chesscom").getByPlaceholder("Opponent notes...");
  await expect(notes).toHaveValue("Resigns early.");

  await page.locator(OPPONENT_NAME).evaluate((element) => (element.firstChild.data = "AnotherOpponent"));

  await expect(page.locator(".ca_chesscom").getByTestId("error-message")).toHaveText("Failed to fetch opponent notes.");
  await expect(notes).toHaveValue("");
});

test("loads and saves opponent notes", async ({ page, api }) => {
  api.opponentNotes = { OpponentName: "Resigns early." };
  await page.goto(CHESSCOM_GAME_URL);

  const notes = page.locator(".ca_chesscom").getByPlaceholder("Opponent notes...");
  await expect(notes).toHaveValue("Resigns early.");
  await notes.fill("Resigns early. Avoid trades.");
  await page.locator(".ca_chesscom").getByRole("button", { name: "Save" }).click();

  await expect.poll(() => api.requestsTo("/opponent-notes", "POST")).toHaveLength(1);
  expect(JSON.parse(api.requestsTo("/opponent-notes", "POST")[0].body)).toEqual({
    username: "MyUser",
    opponentName: "OpponentName",
    notes: "Resigns early. Avoid trades.",
  });
});

test("shows an error when analytics cannot be fetched", async ({ page, api }) => {
  api.userAnalytics = { status: 500, body: {} };
  await page.goto(CHESSCOM_GAME_URL);

  await expect(page.locator(".ca_chesscom").getByTestId("error-message")).toHaveText("Failed to fetch user analytics.");
});

test("does nothing on pages that are not games", async ({ page, api }) => {
  await page.goto("https://www.chess.com/home");
  await page.waitForTimeout(1500);

  await expect(page.locator(".ca_chesscom")).toHaveCount(0);
  expect(api.requests).toHaveLength(0);
});
