import fs from "node:fs";
import path from "node:path";
import {
  CHESSCOM_GAME_URL,
  expect,
  LICHESS_GAME_URL,
  routeModifiedPage,
  setLichessAccessToken,
  test,
} from "./fixtures.js";

const NUMBER_OF_LOADS = 3;
const MAX_MEDIAN_TOTAL_MS = 8_000;
const REPORT_PATH = "test-results/timings.md";

test.use({ mockApi: false, trace: "off" });

test.describe("@timing", () => {
  test.describe.configure({ mode: "serial", retries: 0, timeout: 120_000 });

  test("shows Chess.com insights soon after the page loads", async ({ page }) => {
    await routeModifiedPage(page, CHESSCOM_GAME_URL, "chesscom-game.html", (html) =>
      html.replace(">OpponentName</span>", ">Hikaru</span>"),
    );

    await expectFastInsights(page, "Chess.com", CHESSCOM_GAME_URL);
  });

  test("shows Lichess insights soon after the page loads", async ({ page, serviceWorker }) => {
    test.skip(!process.env.LICHESS_PAT, "Needs a Lichess personal access token in LICHESS_PAT");
    await setLichessAccessToken(serviceWorker, process.env.LICHESS_PAT);
    await routeModifiedPage(page, LICHESS_GAME_URL, "lichess-game.html", (html) =>
      html.replaceAll("OpponentName", "DrNykterstein"),
    );

    await expectFastInsights(page, "Lichess", LICHESS_GAME_URL);
  });
});

async function expectFastInsights(page, platform, url) {
  const timings = [];
  for (let i = 0; i < NUMBER_OF_LOADS; i++) {
    timings.push(await timePageLoad(page, url));
  }

  report(platform, timings);
  expect(median(timings.map(({ total }) => total))).toBeLessThan(MAX_MEDIAN_TOTAL_MS);
}

async function timePageLoad(page, url) {
  const analyticsFetched = page.waitForEvent("requestfinished", {
    predicate: (request) => request.method() === "GET" && request.url().includes("/user-analytics?"),
    timeout: 35_000,
  });
  await page.goto(url, { waitUntil: "commit" });
  const ratingShown = page.waitForFunction(
    () => /^\d{3,4}$/.test(document.querySelector(".ca_facts__fact dd")?.textContent) && Date.now(),
    undefined,
    { timeout: 35_000 },
  );

  const [request, shown] = await Promise.all([analyticsFetched, ratingShown]);
  const loadedAt = await page.evaluate(() => performance.timeOrigin);
  const shownAt = await shown.jsonValue();
  const { startTime, responseEnd } = request.timing();

  return {
    beforeRequest: startTime - loadedAt,
    request: responseEnd,
    rendering: shownAt - startTime - responseEnd,
    total: shownAt - loadedAt,
  };
}

function report(platform, timings) {
  const row = (name, { beforeRequest, request, rendering, total }) =>
    `| ${[name, ...[beforeRequest, request, rendering, total].map((ms) => `${Math.round(ms)} ms`)].join(" | ")} |`;
  const medians = Object.fromEntries(
    Object.keys(timings[0]).map((phase) => [phase, median(timings.map((timing) => timing[phase]))]),
  );
  const table = [
    `### ${platform}: page load to data`,
    "",
    "| Load | Before the request | Request | Rendering | Total |",
    "| --- | --- | --- | --- | --- |",
    ...timings.map((timing, i) => row(i + 1, timing)),
    row("Median", medians),
    "",
    "",
  ].join("\n");

  console.log(table);
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.appendFileSync(REPORT_PATH, table);
}

function median(values) {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
}
