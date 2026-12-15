import { CORS_HEADERS, expect, fixture, setLichessAccessToken, test } from "./fixtures.js";
import { findMisplacedText } from "./text-fit.js";

const CHESSCOM_GAME_URL = "https://www.chess.com/game/live/189582245626";
const LICHESS_URL = process.env.LICHESS_GAME_URL ?? "https://lichess.org/tv";
const BOT_CHECK_TIMEOUT_MS = 5 * 60_000;
const LOADING_TIMEOUT_MS = 30_000;
const EXTENSION_LANGUAGE = process.env.EXTENSION_LANGUAGE ?? "en";
const SCREENSHOTS = `test-results/sites/${EXTENSION_LANGUAGE}`;
const LICHESS_TABS = ["results", "openings", "endings", "clock"];

test.use({ mockApi: false, trace: "off", extensionLanguage: EXTENSION_LANGUAGE });

const rating = (panel) => panel.locator(".ca_facts dd").first();

test.describe("@sites", () => {
  test.describe.configure({ timeout: BOT_CHECK_TIMEOUT_MS + 2 * 60_000 });

  test("fits into a real Chess.com game page", async ({ context }) => {
    const page = await context.newPage();
    await page.goto(CHESSCOM_GAME_URL);
    const panel = page.locator(".ca_chesscom");
    await expect(panel).toBeVisible({ timeout: BOT_CHECK_TIMEOUT_MS });
    await declineCookies(page);
    await expect(rating(panel)).toHaveText(/^\d{3,4}$/, { timeout: LOADING_TIMEOUT_MS });
    await keepPanelOpen(panel);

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
    const page = await context.newPage();
    await page.addInitScript(turnSpectatorIntoPlayer);
    await page.goto(LICHESS_URL);
    const panel = page.locator(".ca_lichess");
    await expect(panel).toBeVisible({ timeout: BOT_CHECK_TIMEOUT_MS });
    await expect(rating(panel)).toHaveText(/^\d{3,4}$/, { timeout: LOADING_TIMEOUT_MS });

    for (const windowWidth of [1440, 1150]) {
      await page.setViewportSize({ width: windowWidth, height: 900 });
      const { width, height } = await panel.boundingBox();
      for (const [i, name] of LICHESS_TABS.entries()) {
        const tab = panel.getByRole("tab").nth(i);
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await page.waitForTimeout(500);
        await panel.screenshot({ path: `${SCREENSHOTS}/lichess-${windowWidth}-${name}.png` });
        expect(await panel.boundingBox()).toMatchObject({ width, height });
        expect(await findMisplacedText(panel)).toEqual([]);
      }
    }

    for (const theme of ["light", "dark", "transp"]) {
      await useTheme(page, ["light", "dark", "transp"], theme);
      await page.screenshot({ path: `${SCREENSHOTS}/lichess-${theme}.png` });
    }
  });
});

function turnSpectatorIntoPlayer() {
  document.addEventListener("DOMContentLoaded", () => {
    if (!document.querySelector(".round__side")) {
      return;
    }
    document.body.classList.add("playing");
    if (!document.querySelector("#user_tag")) {
      document.body.insertAdjacentHTML("afterbegin", '<a id="user_tag" href="/@/Spectator" hidden>Spectator</a>');
    }
  });
}

async function declineCookies(page) {
  const decline = page.getByRole("button", { name: "Reject All" });
  if (await decline.isVisible()) {
    await decline.click();
  }
}

async function keepPanelOpen(panel) {
  const handle = panel.locator(".ca_chesscom__handle");
  if ((await handle.getAttribute("aria-expanded")) === "true") {
    await handle.click();
  }
  await handle.click();
  await expect(handle).toHaveAttribute("aria-expanded", "true");
}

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
