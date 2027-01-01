// @vitest-environment node
import { vi } from "vitest";
import { receiveReport } from "../../server/receive-report.js";

const FEEDBACK = {
  type: "feedback",
  isUseful: false,
  reasons: ["unclear", "notTheReason"],
  note: "Which bishop?",
  kind: "ignoredThreat",
  position: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
  move: "Nd4",
  language: "en",
  sentence: "They were already threatening Bxa4, taking your queen.",
};
const send = (report) => receiveReport({ body: JSON.stringify(report) });

const OLD_PAGE = {
  browser: "unknown",
  system: "unknown",
  cores: null,
  memory: null,
  isPhone: null,
  isAutomated: null,
  build: "unknown",
};
const DEVICE = {
  browser: "Safari 17.2",
  system: "Macintosh",
  cores: 2,
  memory: 0.5,
  isPhone: false,
  isAutomated: false,
  build: "a7865d5",
};
const KEPT_DEVICE = { ...DEVICE, isPhone: 0, isAutomated: 0 };

const VISIT = {
  type: "visit",
  isNew: true,
  isFirstThisWeek: true,
  isFirstThisMonth: false,
  weeks: 0,
  from: "www.reddit.com",
  language: "en",
  isPhone: false,
  hasExtension: true,
  build: "a7865d5",
};

const ERROR = { type: "error", message: "TypeError: x is undefined", where: "games" };

let written;
beforeEach(() => {
  written = vi.spyOn(process.stdout, "write").mockReturnValue(true);
});

const lines = () => written.mock.calls.map(([line]) => JSON.parse(line));
const logged = () => lines().filter(({ event }) => event);
const recorded = () =>
  lines()
    .filter(({ _aws }) => _aws)
    .map((values) => {
      delete values._aws;
      return values;
    });

test.each([
  [{ type: "card", hasStockfish: true }, { CardsWithStockfish: 1 }],
  [{ type: "card", hasStockfish: false }, { CardsWithStockfish: 0 }],
  [{ type: "analysis", ms: 4200 }, { AnalysisTime: 4200 }],
  [ERROR, { WebsiteErrors: 1 }],
  [{ ...ERROR, message: "DownloadError: … answered 403" }, { WebsiteErrors: 1 }],
  [VISIT, { Visitors: 1 }],
  [{ ...VISIT, isNew: false, weeks: 3 }, { Visitors: 0 }],
  [FEEDBACK, { UsefulExplanations: 0 }],
  [{ ...FEEDBACK, isUseful: true, reasons: [], note: "", move: null }, { UsefulExplanations: 1 }],
])("counts %j", async (report, expected) => {
  expect(await send(report)).toEqual({ statusCode: 204 });
  expect(recorded()).toEqual([expected]);
});

test("only logs what the visitor's line or device did, so that it sends no email", async () => {
  await send({ ...ERROR, message: "DownloadError: Failed to fetch" });
  await send({ ...ERROR, message: "DownloadError: … answered 503" });
  await send({ ...ERROR, message: "CannotRunError: WebAssembly is not defined" });
  await send({ type: "analysis", ms: null });

  expect(logged().map(({ event }) => event)).toEqual(["error", "error", "error", "analysis"]);
  expect(recorded()).toEqual([]);
});

test("says which report it refused, and nothing that was in it", async () => {
  expect(await send({ type: "analysis", ms: 600_001 })).toEqual({ statusCode: 400 });
  expect(await send({ type: "somebody" })).toEqual({ statusCode: 400 });
  expect(await receiveReport({ body: "somebody" })).toEqual({ statusCode: 400 });

  expect(lines()).toEqual([
    { event: "refused", type: "analysis" },
    { event: "refused", type: "unknown" },
    { event: "refused", type: "unknown" },
  ]);
});

test("keeps the feedback, and nothing that wasn't asked for", async () => {
  await send({ ...FEEDBACK, username: "somebody" });

  const { type, ...feedback } = FEEDBACK;
  const kept = { ...feedback, isUseful: 0, isAddedNote: 0, reasons: "unclear notTheReason" };
  expect(logged()).toEqual([{ event: type, ...kept }]);
});

test('keeps a note that was added after "Yes", without counting a second answer', async () => {
  await send({ ...FEEDBACK, isUseful: true, isAddedNote: true, reasons: [] });

  expect(logged()).toMatchObject([{ event: "feedback", isUseful: 1, isAddedNote: 1, note: "Which bishop?" }]);
  expect(recorded()).toEqual([]);
});

test("writes a line for each thing that was used, so that they can be added up", async () => {
  await send({ type: "use", counts: { solveFirst: 2, miss: 1 }, before: { solveFirst: 4, miss: 0 } });

  expect(logged()).toEqual([
    { event: "use", name: "solveFirst", times: 2, isFirstToday: 0, reaches2: 0, reaches5: 1, reaches10: 0 },
    { event: "use", name: "miss", times: 1, isFirstToday: 1, reaches2: 0, reaches5: 0, reaches10: 0 },
  ]);
});

test("keeps visits, ratings and errors without anything that says who", async () => {
  await send({ ...VISIT, username: "somebody" });
  await send({ type: "player", site: "lichess", rating: 1400, speed: "blitz", username: "somebody" });
  await send({ ...ERROR, build: "a7865d5" });

  expect(logged().map(({ event }) => event)).toEqual(["visit", "player", "error"]);
  expect(JSON.stringify(lines())).not.toContain("somebody");
});

test("keeps what's needed to find an error, and takes the shorter report of an older page", async () => {
  await send({ ...ERROR, at: "26:4382 23:338", isBlank: true, language: "ru", ...DEVICE });
  await send({ ...ERROR, build: "a7865d5" });

  const { type, ...kept } = ERROR;
  expect(logged()).toEqual([
    { event: type, ...kept, at: "26:4382 23:338", isBlank: 1, language: "ru", ...KEPT_DEVICE },
    { event: type, ...kept, at: null, isBlank: null, language: "unknown", ...OLD_PAGE, build: "a7865d5" },
  ]);
});

test("keeps which site gave no games, and what it answered", async () => {
  await send({
    type: "problem",
    problem: "noAnswer",
    site: "chesscom",
    answer: "403",
    ...DEVICE,
    username: "somebody",
  });
  await send({ type: "problem", problem: "offline", site: "lichess", answer: null, ...DEVICE });

  expect(logged()).toEqual([
    { event: "problem", problem: "noAnswer", site: "chesscom", answer: "403", ...KEPT_DEVICE },
    { event: "problem", problem: "offline", site: "lichess", answer: "none", ...KEPT_DEVICE },
  ]);
});

test.each([
  ["its whole user agent", { browser: "Mozilla/5.0 (Windows NT 6.1)" }],
  ["a system we don't know", { system: "somebody's laptop" }],
  ["its exact number of cores", { cores: 24 }],
  ["its exact memory", { memory: 64 }],
])("turns away a report with %s", async (_, detail) => {
  expect(await send({ type: "analysis", ms: 9000, ...DEVICE, ...detail })).toEqual({ statusCode: 400 });
});

const NOT_LEFT = { leftMs: null, leftTo: "unknown", cardKind: "unknown" };
const RETURN = { type: "return", awayMs: 45_000, leftMs: 4000, storyMs: null, cardKind: "answered" };

test("keeps which extension made a card, why it had no Stockfish, and how long the story took", async () => {
  await send({ type: "card", hasStockfish: false, version: "1.10.0", why: "slow", username: "somebody" });
  await send({ type: "analysis", moves: 81, ms: 9000, storyMs: 3000, ...DEVICE });

  expect(logged()).toEqual([
    { event: "card", hasStockfish: 0, version: "1.10.0", why: "slow" },
    { event: "analysis", moves: 81, ms: 9000, storyMs: 3000, ...NOT_LEFT, ...KEPT_DEVICE },
  ]);
});

test("keeps how long a tried move waited for its answer, or that the player didn't", async () => {
  await send({ type: "answer", ms: 900, leftMs: null, hadStockfish: true, ...DEVICE, username: "somebody" });
  await send({ type: "answer", ms: null, leftMs: 600_000, hadStockfish: false, ...DEVICE });
  await send({ type: "answer", ms: null, leftMs: null, hadStockfish: false, ...DEVICE });

  expect(logged()).toEqual([
    { event: "answer", ms: 900, leftMs: null, hadStockfish: 1, ...KEPT_DEVICE },
    { event: "answer", ms: null, leftMs: 600_000, hadStockfish: 0, ...KEPT_DEVICE },
    { event: "answer", ms: null, leftMs: null, hadStockfish: 0, ...KEPT_DEVICE },
  ]);
  expect(recorded()).toEqual([]);
  expect(await send({ type: "answer", ms: 900 })).toEqual({ statusCode: 400 });
  expect(await send({ type: "answer", ms: 600_001, hadStockfish: true })).toEqual({ statusCode: 400 });
});

test("keeps how long a player stayed who left before the end, without calling it a failure", async () => {
  await send({ type: "analysis", ms: null, storyMs: 3000, leftMs: 4000 });

  expect(logged()).toEqual([
    { event: "analysis", moves: null, ms: null, storyMs: 3000, ...NOT_LEFT, leftMs: 4000, ...OLD_PAGE },
  ]);
  expect(recorded()).toEqual([]);
});

test("keeps where a player went, what the card had brought, and that they came back", async () => {
  await send({ type: "analysis", ms: null, leftMs: 4000, leftTo: "elsewhere", cardKind: "answered", ...DEVICE });
  await send({ ...RETURN, ...DEVICE, username: "somebody" });
  await send({ ...RETURN, awayMs: 86_400_000, storyMs: 3000, cardKind: null, ...DEVICE });

  expect(logged()).toEqual([
    {
      event: "analysis",
      moves: null,
      ms: null,
      storyMs: null,
      leftMs: 4000,
      leftTo: "elsewhere",
      cardKind: "answered",
      ...KEPT_DEVICE,
    },
    { event: "return", awayMs: 45_000, leftMs: 4000, storyMs: null, cardKind: "answered", ...KEPT_DEVICE },
    { event: "return", awayMs: 86_400_000, leftMs: 4000, storyMs: 3000, cardKind: "none", ...KEPT_DEVICE },
  ]);
  expect(recorded()).toEqual([]);
});

test("still counts reports from pages that were open before the versions and the story's time", async () => {
  await send({ type: "card", hasStockfish: true });
  await send({ type: "analysis", ms: 9000 });

  expect(logged()).toEqual([
    { event: "card", hasStockfish: 1, version: "unknown", why: "none" },
    { event: "analysis", moves: null, ms: 9000, storyMs: null, ...NOT_LEFT, ...OLD_PAGE },
  ]);
});

test("reads a body that arrives in base64", async () => {
  const body = Buffer.from(JSON.stringify({ type: "analysis", ms: 10 })).toString("base64");

  expect(await receiveReport({ body, isBase64Encoded: true })).toEqual({ statusCode: 204 });
});

test.each([
  ["no body", {}],
  ["something that isn't JSON", { body: "{" }],
  ["null", { body: "null" }],
  ["an unknown type", { body: JSON.stringify({ type: "constructor" }) }],
  ["a list for a type", { body: JSON.stringify({ type: ["card"], hasStockfish: "yes" }) }],
  ["a time that isn't a number", { body: JSON.stringify({ type: "analysis", ms: "fast" }) }],
  ["a time of a week", { body: JSON.stringify({ type: "analysis", ms: 604_800_000 }) }],
  ["a story that took a week", { body: JSON.stringify({ type: "analysis", ms: 10, storyMs: 604_800_000 }) }],
  ["leaving after a week", { body: JSON.stringify({ type: "analysis", ms: null, leftMs: 604_800_000 }) }],
  ["leaving for an address", { body: JSON.stringify({ type: "analysis", ms: null, leftTo: "https://x.com" }) }],
  ["a made-up kind of card", { body: JSON.stringify({ type: "analysis", ms: 10, cardKind: "somebody's" }) }],
  ["coming back after a month", { body: JSON.stringify({ ...RETURN, awayMs: 2_592_000_000 }) }],
  ["coming back without having left", { body: JSON.stringify({ ...RETURN, leftMs: null }) }],
  ["coming back to somebody's story", { body: JSON.stringify({ ...RETURN, storyMs: "somebody's" }) }],
  ["coming back to a made-up kind of card", { body: JSON.stringify({ ...RETURN, cardKind: "somebody's" }) }],
  ["a version that isn't one", { body: JSON.stringify({ type: "card", hasStockfish: true, version: "somebody" }) }],
  ["a made-up why", { body: JSON.stringify({ type: "card", hasStockfish: false, why: "somebody lost" }) }],
  ["a note that's too long", { body: JSON.stringify({ ...FEEDBACK, note: "a".repeat(281) }) }],
  ["a reason we don't offer", { body: JSON.stringify({ ...FEEDBACK, reasons: ["rude"] }) }],
  ["a position that isn't one", { body: JSON.stringify({ ...FEEDBACK, position: "somebody lost" }) }],
  ["an added note that's neither yes nor no", { body: JSON.stringify({ ...FEEDBACK, isAddedNote: "somebody" }) }],
  ["a move that isn't one", { body: JSON.stringify({ ...FEEDBACK, move: "<script>" }) }],
  ["an exact rating", { body: JSON.stringify({ type: "player", site: "lichess", rating: 1456, speed: "blitz" }) }],
  ["a use we don't know", { body: JSON.stringify({ type: "use", counts: { spy: 1 }, before: { spy: 0 } }) }],
  ["no counts", { body: JSON.stringify({ type: "use", counts: null, before: null }) }],
  ["a visit from an address", { body: JSON.stringify({ ...VISIT, from: "https://x.com/somebody" }) }],
  ["a huge report", { body: JSON.stringify({ ...FEEDBACK, padding: "a".repeat(3000) }) }],
])("turns away %s, and keeps no more than its type", async (_, event) => {
  expect(await receiveReport(event)).toEqual({ statusCode: 400 });
  expect(lines()).toEqual([
    { event: "refused", type: expect.stringMatching(/^(?:analysis|card|feedback|player|return|unknown|use|visit)$/) },
  ]);
});
