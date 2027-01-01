import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { blockStorage } from "./support/block-storage.js";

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
  sessionStorage.clear();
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
    {
      type: "analysis",
      moves: 81,
      ms: 9000,
      storyMs: 3000,
      leftMs: null,
      leftTo: null,
      cardKind: null,
      ...DEVICE,
      cores: 8,
      build: "local",
    },
  ]);
});

const LEFT = { game: "chesscom/1", moves: 81, storyMs: null, leftMs: 9876, cardKind: "answered" };
const leaveTab = () => vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

test.each([
  ["a minute", 60_999, 60_000],
  ["a week, as a day", 604_800_000, 86_400_000],
  ["no time, after the clock was set back", -5_000, 0],
])("says once that a player was away for %s, to the second", (_, passed, awayMs) => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
  leaveTab();
  usage.reportLeaving(LEFT);
  clock.mockReturnValue(1_800_000_000_000 + passed);

  expect(usage.reportReturnTo("chesscom/2")).toBe(false);
  expect(usage.reportReturnTo("chesscom/1")).toBe(true);
  expect(usage.reportReturnTo("chesscom/1")).toBe(true);

  expect(sent("analysis")).toMatchObject([{ leftMs: 9876, leftTo: "elsewhere" }]);
  expect(sent("return")).toEqual([
    {
      type: "return",
      awayMs,
      leftMs: 9000,
      storyMs: null,
      cardKind: "answered",
      ...DEVICE,
      cores: expect.any(Number),
      build: "local",
    },
  ]);
});

test("reports a wait of more than ten minutes as ten, because the server takes no more", () => {
  usage.reportAnswer({ ms: 1234, hadStockfish: true });
  usage.reportAnswer({ leftMs: 3_600_000, hadStockfish: false });

  expect(sent("answer")).toMatchObject([
    { ms: 1234, leftMs: null, hadStockfish: true },
    { ms: null, leftMs: 600_000, hadStockfish: false },
  ]);
});

test("remembers nothing of a game that's left by a player who isn't counted", () => {
  usage.saveIsUncounted(true);
  leaveTab();

  usage.reportLeaving(LEFT);

  expect(sessionStorage).toHaveLength(0);
  expect(usage.reportReturnTo("chesscom/1")).toBe(false);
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

test.each([
  ["blocks all cookies", () => blockStorage()],
  [
    "has no room left",
    () =>
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("Full", "QuotaExceededError");
      }),
  ],
])("counts nothing from a browser that %s, because every page would look like a new visitor", async (_, spoil) => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  spoil();
  await openInNewTab();
  useEverything();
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

const ASSETS = `${window.location.origin}/assets/index-a1.js`;
const listen = () => {
  const listeners = vi.spyOn(window, "addEventListener");
  usage.listenForErrors();
  const [throwError, reject] = ["error", "unhandledrejection"].map(
    (wanted) => listeners.mock.calls.find(([event]) => event === wanted)[1],
  );
  return { throwError: (error) => throwError({ error }), reject: (reason) => reject({ reason }) };
};
const errorWith = (stack, message = "x is null") =>
  Object.assign(new TypeError(message), { stack: [`TypeError: ${message}`, ...stack].join("\n") });

test("reports a few errors in our own code, without the address that they happened at", () => {
  const { throwError } = listen();
  const error = errorWith(
    [`    at rp (${ASSETS}:26:4382)`, `    at ${ASSETS}:23:338`, `App@${ASSETS}:7:1`, `App@${ASSETS}:8:1`],
    "Can't read https://chessgameinsights.com/lichess/abcd1234#you=Somebody of undefined",
  );
  for (let i = 0; i < 5; i++) throwError(error);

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

const EXTENSION = "    at a (chrome-extension://abcd/assets/inject.js:1:2)";

test("only reports what nobody caught when our own code took part in it", () => {
  const { throwError, reject } = listen();
  throwError(errorWith([EXTENSION]));
  throwError(errorWith(["a@webkit-masked-url://hidden/:1:2"]));
  throwError(errorWith(["    at <anonymous>:2:71", `    at ${window.location.origin}/games:1:1`]));
  throwError(null);
  reject("Object Not Found Matching Id:2, MethodName:update, ParamCount:4");
  reject(undefined);
  expect(sent("error")).toEqual([]);

  reject(errorWith([EXTENSION, `    at b (${ASSETS}:3:4)`]));
  expect(sent("error")).toHaveLength(1);
});

test("reports a page that failed, whatever its stack says, but not an engine that was stopped", () => {
  usage.reportError(errorWith([EXTENSION]));
  usage.reportError(new DOMException("The engine was stopped", "AbortError"));

  expect(sent("error")).toHaveLength(1);
});

test.each(["/index.html", "/Games", "/en-us"])("reports an error at an address that we don't have: %s", (address) => {
  window.history.replaceState(null, "", address);
  usage.reportError(new Error("Broken"));

  expect(sent("error")).toMatchObject([{ where: "other" }]);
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
