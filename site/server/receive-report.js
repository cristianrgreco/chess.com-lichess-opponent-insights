import { recordMetrics } from "../../api/src/core/metrics.js";
import {
  CARD_KINDS,
  EXTENSION_VERSION,
  LEFT_TO,
  LONGEST_AWAY_MS,
  LONGEST_MESSAGE,
  LONGEST_NOTE,
  LONGEST_WAIT_MS,
  MOST_CORES,
  MOST_MEMORY_GB,
  PAGE,
  RATING_BAND,
  REASONS,
  SYSTEMS,
  USES,
  WITHOUT_STOCKFISH,
} from "../src/usage/contract.js";

const LONGEST_REPORT = 2_048;
const LONGEST_SENTENCE = 400;
const POSITION = /^[pnbrqkPNBRQK1-8/]{15,71} [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d{1,3} \d{1,3}$/;
const MOVE = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
const NAME = /^[A-Za-z]{1,40}$/;
const LANGUAGE = /^[a-z]{2}$/;
const HOST = /^[a-z0-9.-]{1,80}$/;
const BUILD = /^[a-z0-9]{1,12}$/;
const POSITIONS = /^\d{1,5}:\d{1,7}(?: \d{1,5}:\d{1,7}){0,2}$/;
const ANSWER = /^[A-Za-z0-9]{1,30}$/;
const BROWSER = /^[A-Za-z]{1,20}(?: \d{1,4}(?:\.\d{1,3})?)?$/;
const SPEEDS = ["ultraBullet", "bullet", "blitz", "rapid", "classical", "daily"];
const SITES = ["chesscom", "lichess"];
const HIGHEST_RATING = 4_000;
const MOST_WEEKS = 520;
const MOST_TIMES = 9_999;
const MOST_MOVES = 1_200;
const UNKNOWN = "unknown";
const PROBLEM = "problem_";
const FAILED_ELSEWHERE = /^(?:DownloadError: (?!.* answered 4\d\d$)|CannotRunError: )/;

const isBoolean = (value) => typeof value === "boolean";
const isCount = (value, most) => Number.isInteger(value) && value >= 0 && value <= most;
const isCounts = (value) =>
  value !== null &&
  typeof value === "object" &&
  Object.entries(value).every(([name, times]) => USES.includes(name) && isCount(times, MOST_TIMES));
const isText = (value, longest) => typeof value === "string" && value.length <= longest;
const isMatch = (value, pattern) => typeof value === "string" && pattern.test(value);
const toNumbers = (values) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, isBoolean(value) ? Number(value) : value]));
const log = (event, values) => process.stdout.write(`${JSON.stringify({ event, ...toNumbers(values) })}\n`);
const orNull = (value, isValid) => value === null || isValid(value);
const isMissingOr = (value, isValid) => value === undefined || orNull(value, isValid);
const isDevice = ({ browser, system, cores, memory, isPhone, isAutomated, build }) =>
  isMissingOr(browser, () => isMatch(browser, BROWSER)) &&
  isMissingOr(system, () => system === UNKNOWN || SYSTEMS.includes(system)) &&
  isMissingOr(cores, () => isCount(cores, MOST_CORES)) &&
  isMissingOr(memory, () => typeof memory === "number" && memory > 0 && memory <= MOST_MEMORY_GB) &&
  [isPhone, isAutomated].every((value) => isMissingOr(value, isBoolean)) &&
  isMissingOr(build, () => isMatch(build, BUILD));
const deviceOf = ({ browser, system, cores, memory, isPhone, isAutomated, build }) => ({
  browser: browser ?? UNKNOWN,
  system: system ?? UNKNOWN,
  cores: cores ?? null,
  memory: memory ?? null,
  isPhone: isPhone ?? null,
  isAutomated: isAutomated ?? null,
  build: build ?? UNKNOWN,
});
const isTimeOrNull = (value) => orNull(value, (ms) => isCount(ms, LONGEST_WAIT_MS));
const isCardKind = (value) => isMissingOr(value, () => CARD_KINDS.includes(value));
const nameOf = (value) => (value === undefined ? UNKNOWN : (value ?? "none"));

const REPORTS = {
  card: {
    isValid: ({ hasStockfish, version = null, why = null }) =>
      isBoolean(hasStockfish) &&
      orNull(version, () => isMatch(version, EXTENSION_VERSION)) &&
      orNull(why, () => WITHOUT_STOCKFISH.includes(why)),
    record: ({ hasStockfish, version = null, why = null }) => {
      log("card", { hasStockfish, version: version ?? "unknown", why: why ?? "none" });
      recordMetrics({ CardsWithStockfish: hasStockfish ? 1 : 0 });
    },
  },
  visit: {
    isValid: ({ isNew, isFirstThisWeek, isFirstThisMonth, weeks, from, language, hasExtension, ...device }) =>
      [isNew, isFirstThisWeek, isFirstThisMonth, hasExtension].every(isBoolean) &&
      isCount(weeks, MOST_WEEKS) &&
      isMatch(from, HOST) &&
      isMatch(language, LANGUAGE) &&
      isDevice(device),
    record: ({ isNew, isFirstThisWeek, isFirstThisMonth, weeks, from, language, hasExtension, ...device }) => {
      const visit = { isNew, isFirstThisWeek, isFirstThisMonth, weeks, from, language, hasExtension };
      log("visit", { ...visit, ...deviceOf(device) });
      recordMetrics({ Visitors: isNew ? 1 : 0 });
    },
  },
  player: {
    isValid: ({ site, rating, speed }) =>
      SITES.includes(site) && isCount(rating, HIGHEST_RATING) && rating % RATING_BAND === 0 && SPEEDS.includes(speed),
    record: ({ site, rating, speed }) => log("player", { site, rating, speed }),
  },
  use: {
    isValid: ({ counts, before }) =>
      isCounts(counts) && isCounts(before) && Object.keys(counts).every((name) => Object.hasOwn(before, name)),
    record: ({ counts, before }) => {
      for (const [name, times] of Object.entries(counts)) {
        const reaches = (total) => before[name] < total && before[name] + times >= total;
        log("use", {
          name,
          times,
          isFirstToday: reaches(1),
          reaches2: reaches(2),
          reaches5: reaches(5),
          reaches10: reaches(10),
        });
      }
    },
  },
  error: {
    isValid: ({ message, where, at, isBlank, language, ...device }) =>
      isText(message, LONGEST_MESSAGE) &&
      isMatch(where, PAGE) &&
      isMissingOr(at, () => isMatch(at, POSITIONS)) &&
      isMissingOr(isBlank, isBoolean) &&
      isMissingOr(language, () => isMatch(language, LANGUAGE)) &&
      isDevice(device),
    record: ({ message, where, at = null, isBlank = null, language = UNKNOWN, ...device }) => {
      log("error", { message, where, at, isBlank, language, ...deviceOf(device) });
      if (!FAILED_ELSEWHERE.test(message)) recordMetrics({ WebsiteErrors: 1 });
    },
  },
  problem: {
    isValid: ({ problem, site, answer, ...device }) =>
      USES.includes(`${PROBLEM}${problem}`) &&
      SITES.includes(site) &&
      orNull(answer, () => isMatch(answer, ANSWER)) &&
      isDevice(device),
    record: ({ problem, site, answer, ...device }) =>
      log("problem", { problem, site, answer: answer ?? "none", ...deviceOf(device) }),
  },
  analysis: {
    isValid: ({ ms, storyMs = null, leftMs = null, leftTo, cardKind, moves, ...device }) =>
      [ms, storyMs, leftMs].every(isTimeOrNull) &&
      isMissingOr(leftTo, () => LEFT_TO.includes(leftTo)) &&
      isCardKind(cardKind) &&
      isMissingOr(moves, () => isCount(moves, MOST_MOVES)) &&
      isDevice(device),
    record: ({ ms, storyMs = null, leftMs = null, leftTo, cardKind, moves = null, ...device }) => {
      const left = { leftMs, leftTo: nameOf(leftTo) };
      log("analysis", { ms, storyMs, ...left, cardKind: nameOf(cardKind), moves, ...deviceOf(device) });
      if (ms !== null) recordMetrics({ AnalysisTime: ms });
    },
  },
  answer: {
    isValid: ({ ms = null, leftMs = null, hadStockfish, ...device }) =>
      [ms, leftMs].every(isTimeOrNull) && isBoolean(hadStockfish) && isDevice(device),
    record: ({ ms = null, leftMs = null, hadStockfish, ...device }) =>
      log("answer", { ms, leftMs, hadStockfish, ...deviceOf(device) }),
  },
  return: {
    isValid: ({ awayMs, leftMs, storyMs, cardKind, ...device }) =>
      isCount(awayMs, LONGEST_AWAY_MS) &&
      isCount(leftMs, LONGEST_WAIT_MS) &&
      isTimeOrNull(storyMs) &&
      isCardKind(cardKind) &&
      isDevice(device),
    record: ({ awayMs, leftMs, storyMs, cardKind, ...device }) =>
      log("return", { awayMs, leftMs, storyMs, cardKind: nameOf(cardKind), ...deviceOf(device) }),
  },
  feedback: {
    isValid: ({ isUseful, isAddedNote, reasons, note, kind, position, move, language, sentence }) =>
      isBoolean(isUseful) &&
      isMissingOr(isAddedNote, isBoolean) &&
      Array.isArray(reasons) &&
      reasons.length <= REASONS.length &&
      reasons.every((reason) => REASONS.includes(reason)) &&
      isText(note, LONGEST_NOTE) &&
      isMatch(kind, NAME) &&
      isMatch(position, POSITION) &&
      orNull(move, () => isMatch(move, MOVE)) &&
      isMatch(language, LANGUAGE) &&
      isText(sentence, LONGEST_SENTENCE),
    record: ({ isUseful, isAddedNote, reasons, note, kind, position, move, language, sentence }) => {
      const said = { isUseful, isAddedNote: isAddedNote ?? false, reasons: reasons.join(" "), note };
      log("feedback", { ...said, kind, position, move, language, sentence });
      if (!isAddedNote) recordMetrics({ UsefulExplanations: isUseful ? 1 : 0 });
    },
  },
};

function readReport({ body, isBase64Encoded }) {
  if (typeof body !== "string" || body.length > LONGEST_REPORT * 2) return null;
  const text = isBase64Encoded ? Buffer.from(body, "base64").toString("utf8") : body;
  if (Buffer.byteLength(text) > LONGEST_REPORT) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function receiveReport(event) {
  const report = readReport(event);
  const type = Object.keys(REPORTS).find((name) => name === report?.type) ?? UNKNOWN;
  if (!REPORTS[type]?.isValid(report)) {
    log("refused", { type });
    return { statusCode: 400 };
  }
  REPORTS[type].record(report);
  return { statusCode: 204 };
}
