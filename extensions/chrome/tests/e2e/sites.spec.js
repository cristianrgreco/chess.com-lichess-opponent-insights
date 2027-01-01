import {
  CORS_HEADERS,
  expect,
  FINISHED_LICHESS_URL,
  fixture,
  LIVE_CHESSCOM_GAME_URL,
  LIVE_LICHESS_URL,
  setLichessAccessToken,
  test,
  turnSpectatorIntoPlayer,
  turnVisitorIntoPlayerOfFinishedGame,
} from "./fixtures.js";
import { findMisplacedText } from "./measure.js";

const BOT_CHECK_TIMEOUT_MS = 5 * 60_000;
const LOADING_TIMEOUT_MS = 30_000;
const EXTENSION_LANGUAGE = process.env.EXTENSION_LANGUAGE ?? "en";
const SCREENSHOTS = `test-results/sites/${EXTENSION_LANGUAGE}`;
const LICHESS_DEFAULT_ZOOM = 80;
const LICHESS_WINDOWS = [
  { windowWidth: 1440, panelClass: /^(?!.*--slim)/ },
  { windowWidth: 1280, zoom: 100, panelClass: /--slim/ },
  { windowWidth: 1150, panelClass: /--slim/ },
];
const LICHESS_TABS = ["results", "openings", "endings", "clock"];

test.use({ mockApi: false, trace: "off", extensionLanguage: EXTENSION_LANGUAGE });

const rating = (panel) => panel.locator(".ca_facts dd").first();

test.describe("@sites", () => {
  test.describe.configure({ timeout: BOT_CHECK_TIMEOUT_MS + 2 * 60_000 });

  test("fits into a real Chess.com game page", async ({ context }) => {
    const release = await holdInsights(context);
    const page = await context.newPage();
    await page.goto(LIVE_CHESSCOM_GAME_URL);
    const panel = page.locator(".ca_chesscom");
    await expect(panel).toBeVisible({ timeout: BOT_CHECK_TIMEOUT_MS });
    await declineCookies(page);
    await panel.locator(".ca_chesscom__handle").click();
    await expect(panel).toHaveAttribute("data-open", "true");
    await expect(panel.getByRole("status")).toBeVisible();
    for (const theme of ["light-mode", "dark-mode"]) {
      await useTheme(page, ["light-mode", "dark-mode"], theme);
      await page.screenshot({ path: `${SCREENSHOTS}/chesscom-loading-${theme}.png` });
    }
    expect(await findMisplacedText(panel)).toEqual([]);

    release();
    await expect(rating(panel)).toHaveText(/^\d{3,4}$/, { timeout: LOADING_TIMEOUT_MS });

    for (const height of [720, 950]) {
      await page.setViewportSize({ width: 1440, height });
      for (const theme of ["light-mode", "dark-mode"]) {
        await useTheme(page, ["light-mode", "dark-mode"], theme);
        await page.screenshot({ path: `${SCREENSHOTS}/chesscom-${height}-${theme}.png` });
      }
      expect(await isOnTop(panel.locator(".ca_chesscom__chevron"))).toBe(true);
      const content = panel.locator(".ca_chesscom__content");
      expect(await content.evaluate((element) => element.scrollHeight - element.clientHeight)).toEqual(0);
      expect(await findMisplacedText(panel)).toEqual([]);
    }
    await expect(panel.locator(".ca_openings__opening").first()).toHaveCSS("font-size", "12px");
  });

  for (const layout of ["normal", "theatre", "focus"]) {
    test(`goes from game to card to the next opponent on Chess.com's real board (${layout})`, async ({ context }) => {
      const lookups = [];
      await context.route("**/user-analytics?*", (route) => {
        const { username, gameType } = Object.fromEntries(new URL(route.request().url()).searchParams);
        if (route.request().method() === "GET") lookups.push(`${username} ${gameType}`);
        return route.fulfill({ path: fixture("data", "chesscom-analytics.json"), headers: CORS_HEADERS });
      });
      const page = await context.newPage();
      await page.goto(LIVE_CHESSCOM_GAME_URL);
      const panel = page.locator(".ca_chesscom");
      const card = panel.locator(".ca_postgame");
      await expect(panel).toBeVisible({ timeout: BOT_CHECK_TIMEOUT_MS });
      await declineCookies(page);
      if (layout !== "normal") await page.locator(`#board-controls-${layout}`).dispatchEvent("click");
      lookups.length = 0;

      for (const [id, opponent, timeControl] of [
        [1, "FirstOpponent", "180"],
        [2, "SecondOpponent", "600"],
      ]) {
        await page.evaluate((path) => history.pushState(null, "", path), `/game/${id}`);
        await page.evaluate(playOnRealBoard, { opponent, timeControl, isOver: false });
        await expect(panel.getByRole("heading", { name: opponent })).toBeVisible();
        await expect(card).toHaveCount(0);

        await page.evaluate(playOnRealBoard, { opponent, timeControl, isOver: true });
        await expect(card.getByRole("link").first()).toBeVisible({ timeout: LOADING_TIMEOUT_MS });
        await page.screenshot({ path: `${SCREENSHOTS}/chesscom-${layout}-game-${id}.png` });
        await expect.poll(() => isOnTop(panel.locator(".ca_chesscom__chevron"))).toBe(true);
      }
      expect(lookups).toEqual(["FirstOpponent blitz", "SecondOpponent rapid"]);
    });
  }

  test("fits into a real Lichess game page", async ({ context, serviceWorker }) => {
    await setLichessAccessToken(serviceWorker, process.env.LICHESS_PAT);
    if (!process.env.LICHESS_PAT) {
      await context.route("**/user-analytics?*", (route) =>
        route.fulfill({ path: fixture("data", "lichess-analytics.json"), headers: CORS_HEADERS }),
      );
    }
    const release = await holdInsights(context);
    const page = await context.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(turnSpectatorIntoPlayer);
    await page.goto(LIVE_LICHESS_URL);
    const panel = page.locator(".ca_lichess");
    await expect(panel).toBeVisible({ timeout: BOT_CHECK_TIMEOUT_MS });
    await ignoreNavigation(page);
    await expect(panel.getByRole("status")).toBeVisible();
    await checkEveryLichessTab(page, panel, "lichess-loading");

    release();
    await expect(rating(panel)).toHaveText(/^\d{3,4}$/, { timeout: LOADING_TIMEOUT_MS });
    await checkEveryLichessTab(page, panel, "lichess");
    await stepBackAfterClickingATab(page, panel);

    for (const theme of ["light", "dark", "transp"]) {
      await useTheme(page, ["light", "dark", "transp"], theme);
      await page.screenshot({ path: `${SCREENSHOTS}/lichess-${theme}.png` });
    }
  });

  test("keeps the card on a real Lichess analysis page, which replaces the column that it's in", async ({
    context,
    serviceWorker,
  }) => {
    await setLichessAccessToken(serviceWorker);
    const page = await context.newPage();
    await page.addInitScript(turnVisitorIntoPlayerOfFinishedGame);
    await page.goto(FINISHED_LICHESS_URL);
    const card = page.locator(".analyse__side .ca_lichess--finished");
    await expect(card).toBeVisible({ timeout: BOT_CHECK_TIMEOUT_MS });
    await expect(page.locator(".analyse__board piece").first()).toBeVisible({ timeout: LOADING_TIMEOUT_MS });
    await expect(card.getByRole("link").first()).toBeVisible({ timeout: LOADING_TIMEOUT_MS });
    await page.screenshot({ path: `${SCREENSHOTS}/lichess-analysis.png` });
    expect(await findMisplacedText(card, { mayWrap: true })).toEqual([]);
  });
});

function playOnRealBoard({ opponent, timeControl, isOver }) {
  const { game } = document.querySelector("wc-chess-board");
  window.realGame ??= {
    headers: game.getHeaders(),
    tcn: game.getTCN(),
    times: game.getLine(0).map(({ time }) => time),
  };
  const { headers, tcn, times } = window.realGame;
  window.context.user = { username: headers.Black };
  game.createGame({
    headers: { ...headers, White: opponent, TimeControl: timeControl, Result: isOver ? "0-1" : "*" },
    tcn: isOver ? tcn : "",
    times: isOver ? times : [],
    variant: "chess",
  });
}

async function holdInsights(context) {
  const { promise, resolve } = Promise.withResolvers();
  await context.route("**/user-analytics?*", async (route) => {
    await promise;
    await route.fallback();
  });
  return resolve;
}

async function checkEveryLichessTab(page, panel, screenshotName) {
  for (const { windowWidth, zoom = LICHESS_DEFAULT_ZOOM, panelClass } of LICHESS_WINDOWS) {
    await page.setViewportSize({ width: windowWidth, height: 900 });
    await page.evaluate((size) => document.body.style.setProperty("---zoom", size), zoom);
    await expect(panel).toHaveClass(panelClass);
    const { width, height } = await panel.boundingBox();
    for (const [i, name] of LICHESS_TABS.entries()) {
      const tab = panel.getByRole("tab").nth(i);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await panel.screenshot({ path: `${SCREENSHOTS}/${screenshotName}-${windowWidth}-${name}.png` });
      expect(await panel.boundingBox()).toMatchObject({ width, height });
      expect(await findMisplacedText(panel)).toEqual([]);
    }
  }
}

async function stepBackAfterClickingATab(page, panel) {
  const openings = panel.getByRole("tab").nth(1);
  const lastMove = () =>
    page
      .locator("cg-board square.last-move")
      .evaluateAll((squares) => squares.map(({ style }) => style.transform).join(" "));
  await openings.click();
  await expect(async () => {
    const shown = await lastMove();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(lastMove, { timeout: 2000 }).not.toEqual(shown);
  }).toPass({ timeout: LOADING_TIMEOUT_MS });
  await expect(openings).toHaveAttribute("aria-selected", "true");
}

async function declineCookies(page) {
  const decline = page.getByRole("button", { name: "Reject All" });
  if (await decline.isVisible()) {
    await decline.click();
  }
}

const ignoreNavigation = (page) =>
  page.route("**/*", (route) => {
    const request = route.request();
    const leavesPage = request.isNavigationRequest() && request.frame() === page.mainFrame();
    return leavesPage ? route.fulfill({ status: 204 }) : route.fallback();
  });

const isOnTop = (locator) =>
  locator.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const seen = document.elementFromPoint(x + width / 2, y + height / 2);
    return Boolean(seen?.closest("button")?.contains(element));
  });

async function useTheme(page, themes, theme) {
  await page.evaluate(
    ([all, chosen]) => {
      document.documentElement.classList.remove(...all);
      document.documentElement.classList.add(chosen);
    },
    [themes, theme],
  );
  await page.waitForTimeout(500);
}
