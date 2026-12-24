import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

const DAY_MS = 86_400_000;
const FLUSH_MS = 15_000;
let usage;
let sendReport;

async function openInNewTab() {
  vi.resetModules();
  ({ sendReport } = await import("@/usage/reports.js"));
  usage = await import("@/usage/usage.js");
}

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00Z") });
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  await openInNewTab();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const sent = (wanted) => sendReport.mock.calls.map(([report]) => report).filter(({ type }) => type === wanted);

test("counts a visit once a day, and where it came from", async () => {
  window.history.replaceState(null, "", "/chesscom/1?lang=en#moves=e2e4&from=card");
  usage.startCounting();
  expect(sent("visit")).toEqual([
    {
      type: "visit",
      isNew: true,
      isFirstThisWeek: true,
      isFirstThisMonth: true,
      weeks: 0,
      from: "card",
      language: "en",
      isPhone: false,
      hasExtension: true,
      build: "local",
    },
  ]);

  await openInNewTab();
  usage.startCounting();
  expect(sent("visit")).toHaveLength(1);

  vi.advanceTimersByTime(DAY_MS * 7);
  window.history.replaceState(null, "", "/");
  await openInNewTab();
  usage.startCounting();
  expect(sent("visit")).toHaveLength(2);
  expect(sent("visit")[1]).toMatchObject({
    isNew: false,
    isFirstThisWeek: true,
    isFirstThisMonth: false,
    weeks: 1,
    from: "direct",
    hasExtension: false,
  });
});

test("counts a visit in browsers without URL.canParse", async () => {
  vi.spyOn(URL, "canParse", "get").mockReturnValue(undefined);
  const referrer = vi.spyOn(document, "referrer", "get").mockReturnValue("");
  usage.startCounting();
  expect(sent("visit")).toMatchObject([{ from: "direct" }]);

  vi.advanceTimersByTime(DAY_MS);
  referrer.mockReturnValue("https://www.google.com/");
  await openInNewTab();
  usage.startCounting();
  expect(sent("visit")[1]).toMatchObject({ from: "www.google.com" });
});

test("counts a player's rating to within 200 points, once a day for each site, and never who they are", () => {
  const game = recordedGame("chesscom-031");
  usage.reportPlayer(game);
  usage.reportPlayer(game);
  usage.reportPlayer(recordedGame("lichess-113"));

  expect(sent("player")).toEqual([
    { type: "player", site: "chesscom", rating: 1000, speed: "blitz" },
    { type: "player", site: "lichess", rating: expect.any(Number), speed: expect.any(String) },
  ]);
});

test("adds up what's used, and says how often this browser had used it that day", () => {
  usage.countUse("openGame");
  usage.countUse("showBetter");
  usage.countUse("showBetter");
  expect(sent("use")).toEqual([]);
  vi.advanceTimersByTime(FLUSH_MS);
  usage.countUse("showBetter");
  vi.advanceTimersByTime(FLUSH_MS);
  vi.advanceTimersByTime(DAY_MS);
  usage.countUse("showBetter");
  vi.advanceTimersByTime(FLUSH_MS);

  expect(sent("use")).toEqual([
    { type: "use", counts: { openGame: 1, showBetter: 2 }, before: { openGame: 0, showBetter: 0 } },
    { type: "use", counts: { showBetter: 1 }, before: { showBetter: 2 } },
    { type: "use", counts: { showBetter: 1 }, before: { showBetter: 0 } },
  ]);
});

const useEverything = () => {
  usage.startCounting();
  usage.reportPlayer(recordedGame("chesscom-031"));
  usage.countUse("showBetter");
  usage.reportError(new Error("Broken"));
  usage.sendCount({ type: "card", hasStockfish: true });
  vi.advanceTimersByTime(FLUSH_MS);
};

test("counts all of it unless it's told not to", () => {
  useEverything();

  expect(sendReport.mock.calls.map(([{ type }]) => type).toSorted()).toEqual([
    "card",
    "error",
    "player",
    "use",
    "visit",
  ]);
});

test("counts nothing from a browser that asks not to be counted", async () => {
  usage.saveIsUncounted(true);
  await openInNewTab();
  useEverything();

  expect(sendReport).not.toHaveBeenCalled();
});

test("counts nothing from a browser that sends Global Privacy Control", () => {
  vi.stubGlobal("navigator", { ...navigator, globalPrivacyControl: true });
  useEverything();
  vi.unstubAllGlobals();

  expect(sendReport).not.toHaveBeenCalled();
});

test("reports a few errors in our own code, without the address that they happened at", () => {
  const listen = vi.spyOn(window, "addEventListener");
  usage.startCounting();
  const [, onError] = listen.mock.calls.find(([event]) => event === "error");
  const error = new TypeError("Can't read https://chessgameinsights.com/lichess/abcd1234#you=Somebody of undefined");
  for (let i = 0; i < 5; i++) onError({ error });

  expect(sent("error")).toHaveLength(3);
  expect(sent("error")[0]).toEqual({
    type: "error",
    message: "TypeError: Can't read … of undefined",
    where: "home",
    browser: "unknown",
    build: "local",
  });
});

test.each([
  ["Mozilla/5.0 (Windows NT 6.1) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Safari/537.36", "Chrome 109"],
  [
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/118.0.0.0 Safari/537.36",
    "HeadlessChrome 118",
  ],
  ["Mozilla/5.0 (Windows NT 6.1; rv:109.0) Gecko/20100101 Firefox/115.0", "Firefox 115"],
  [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
    "Safari 17.2",
  ],
])("says which browser an error happened in, and nothing else about the device: %s", (userAgent, browser) => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  usage.reportError(new Error("Broken"));

  expect(sent("error")).toEqual([{ type: "error", message: "Error: Broken", where: "home", browser, build: "local" }]);
});
