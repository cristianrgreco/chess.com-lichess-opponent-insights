import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

const DAY_MS = 86_400_000;
const FLUSH_MS = 15_000;
const DEVICE = { browser: "unknown", system: "unknown", cores: 4, memory: null, isPhone: false, isAutomated: false };
let usage;
let sendReport;

async function openInNewTab() {
  vi.resetModules();
  ({ sendReport } = await import("@/usage/reports.js"));
  usage = await import("@/usage/usage.js");
}

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00Z") });
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(4);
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
  window.history.replaceState(null, "", "/chesscom/1#moves=e2e4&from=card");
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
      hasExtension: true,
      ...DEVICE,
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

test.each([
  ["another app, by the name it gives", "?side=white&ref=your-app", "your-app"],
  ["nobody, for a name that could be a person's address", "?ref=somebody@example.com", "direct"],
  ["nobody, for a name that looks like a website", "?ref=www.google.com", "direct"],
  ["nobody, for the extension's card", "?ref=card", "direct"],
])("says that a visit came from %s", (_, query, from) => {
  vi.spyOn(document, "referrer", "get").mockReturnValue("");
  window.history.replaceState(null, "", `/lichess/abcd1234${query}`);
  usage.startCounting();

  expect(sent("visit")).toMatchObject([{ from, hasExtension: false }]);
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

test("says how long an analysis took on what kind of device, without its exact hardware", () => {
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(24);
  usage.reportAnalysis({ moves: 81, ms: 9000, storyMs: 3000 });

  expect(sent("analysis")).toEqual([
    { type: "analysis", moves: 81, ms: 9000, storyMs: 3000, leftMs: null, ...DEVICE, cores: 8, build: "local" },
  ]);
});

test("says which site gave no games and what it answered, and reports the error when it's ours", () => {
  usage.reportProblem("noAnswer", { site: "chesscom", err: { answer: "403" } });
  usage.reportProblem("offline", { site: "lichess", err: { answer: null } });
  expect(sent("error")).toEqual([]);
  usage.reportProblem("unknown", { site: "lichess", err: new TypeError("x is undefined") });

  expect(sent("problem")).toMatchObject([
    { problem: "noAnswer", site: "chesscom", answer: "403" },
    { problem: "offline", site: "lichess", answer: null },
    { problem: "unknown", site: "lichess", answer: null },
  ]);
  expect(sent("error")).toMatchObject([{ message: "TypeError: x is undefined" }]);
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
  error.stack = [
    "TypeError: Can't read it",
    "    at rp (https://chessgameinsights.com/assets/index-a1.js:26:4382)",
    "    at https://chessgameinsights.com/assets/index-a1.js:23:338",
    "App@https://chessgameinsights.com/assets/index-a1.js:7:1",
    "App@https://chessgameinsights.com/assets/index-a1.js:8:1",
  ].join("\n");
  for (let i = 0; i < 5; i++) onError({ error });

  expect(sent("error")).toHaveLength(3);
  expect(sent("error")[0]).toEqual({
    type: "error",
    message: "TypeError: Can't read … of undefined",
    where: "home",
    at: "26:4382 23:338 7:1",
    isBlank: true,
    language: "en",
    ...DEVICE,
    build: "local",
  });
});

const STACK =
  "TypeError: x is null\n    at a (%s://abcd/inject.js:1:2)\n    at b (https://chessgameinsights.com/assets/index-a1.js:3:4)";
const thrownIn = (scheme) => Object.assign(new TypeError("x is null"), { stack: STACK.replace("%s", scheme) });

test.each([
  ["another extension's code in Chrome", thrownIn("chrome-extension")],
  ["another extension's code in Safari", thrownIn("safari-web-extension")],
  ["a script from another site", "Script error."],
  ["an engine that was stopped", new DOMException("The engine was stopped", "AbortError")],
])("doesn't report %s", (_, error) => {
  usage.reportError(error);

  expect(sent("error")).toEqual([]);
});

test("reports our own code when it fails under an extension's", () => {
  const error = thrownIn("https");
  error.stack += "\n    at c (chrome-extension://abcd/inject.js:5:6)";
  usage.reportError(error);

  expect(sent("error")).toHaveLength(1);
});

const [WINDOWS, LINUX] = ["Windows NT 6.1; Win64; x64", "X11; Linux x86_64"];
const WEBKIT = "AppleWebKit/537.36 (KHTML, like Gecko)";
test.each([
  [`Mozilla/5.0 (${WINDOWS}) ${WEBKIT} Chrome/109.0.0.0 Safari/537.36`, "Chrome 109", "Windows"],
  [`Mozilla/5.0 (${LINUX}) ${WEBKIT} HeadlessChrome/118.0.0.0 Safari/537.36`, "HeadlessChrome 118", "Linux"],
  [`Mozilla/5.0 (Linux; Android 14) ${WEBKIT} Chrome/130.0.0.0 Mobile Safari/537.36`, "Chrome 130", "Android"],
  [`Mozilla/5.0 (Windows NT 6.1; rv:109.0) Gecko/20100101 Firefox/115.0`, "Firefox 115", "Windows"],
  [
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${WEBKIT} Version/17.2 Safari/605.1.15`,
    "Safari 17.2",
    "Macintosh",
  ],
  [
    `Mozilla/5.0 (iPhone; CPU iPhone OS 16_4 like Mac OS X) ${WEBKIT} Version/16.4 Safari/604.1`,
    "Safari 16.4",
    "iPhone",
  ],
])("names the browser and the system, and leaves out the rest: %s", (userAgent, browser, system) => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  usage.reportError(new Error("Broken"));

  expect(sent("error")).toMatchObject([{ message: "Error: Broken", ...DEVICE, browser, system }]);
  expect(JSON.stringify(sent("error"))).not.toContain("Mozilla");
});
