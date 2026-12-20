import {
  CORS_HEADERS,
  expect,
  fixture,
  LIVE_CHESSCOM_GAME_URL,
  LIVE_LICHESS_URL,
  setLichessAccessToken,
  test,
  turnSpectatorIntoPlayer,
} from "./fixtures.js";
import { findMisplacedText } from "./text-fit.js";

const BOT_CHECK_TIMEOUT_MS = 5 * 60_000;
const LOADING_TIMEOUT_MS = 30_000;
const EXTENSION_LANGUAGE = process.env.EXTENSION_LANGUAGE ?? "en";
const SCREENSHOTS = `test-results/sites/${EXTENSION_LANGUAGE}`;
const LICHESS_WINDOWS = [
  { windowWidth: 1440, panelClass: /^(?!.*--slim)/ },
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
    await keepPanelOpen(panel);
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
      const content = panel.locator(".ca_chesscom__content");
      expect(await content.evaluate((element) => element.scrollHeight - element.clientHeight)).toEqual(0);
      expect(await findMisplacedText(panel)).toEqual([]);
    }
    await expect(panel.locator(".ca_openings__opening").first()).toHaveCSS("font-size", "12px");
  });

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

    for (const theme of ["light", "dark", "transp"]) {
      await useTheme(page, ["light", "dark", "transp"], theme);
      await page.screenshot({ path: `${SCREENSHOTS}/lichess-${theme}.png` });
    }
  });
});

async function holdInsights(context) {
  const { promise, resolve } = Promise.withResolvers();
  await context.route("**/user-analytics?*", async (route) => {
    await promise;
    await route.fallback();
  });
  return resolve;
}

async function checkEveryLichessTab(page, panel, screenshotName) {
  for (const { windowWidth, panelClass } of LICHESS_WINDOWS) {
    await page.setViewportSize({ width: windowWidth, height: 900 });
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

async function declineCookies(page) {
  const decline = page.getByRole("button", { name: "Reject All" });
  if (await decline.isVisible()) {
    await decline.click();
  }
}

async function keepPanelOpen(panel) {
  const handle = panel.locator(".ca_chesscom__handle");
  await handle.click();
  if ((await handle.getAttribute("aria-expanded")) === "false") {
    await handle.click();
  }
  await expect(handle).toHaveAttribute("aria-expanded", "true");
}

const ignoreNavigation = (page) =>
  page.route("**/*", (route) => {
    const request = route.request();
    const leavesPage = request.isNavigationRequest() && request.frame() === page.mainFrame();
    return leavesPage ? route.fulfill({ status: 204 }) : route.fallback();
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
