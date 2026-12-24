import { recordMetrics } from "../../api/src/core/metrics.js";
import {
  EXTENSION_VERSION,
  LONGEST_MESSAGE,
  LONGEST_NOTE,
  RATING_BAND,
  REASONS,
  USES,
  WITHOUT_STOCKFISH,
} from "../src/usage/contract.js";

const LONGEST_REPORT = 2_048;
const LONGEST_ANALYSIS_MS = 600_000;
const LONGEST_SENTENCE = 400;
const POSITION = /^[pnbrqkPNBRQK1-8/]{15,71} [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d{1,3} \d{1,3}$/;
const MOVE = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
const NAME = /^[A-Za-z]{1,40}$/;
const LANGUAGE = /^[a-z]{2}$/;
const HOST = /^[a-z0-9.-]{1,80}$/;
const BUILD = /^[a-z0-9]{1,12}$/;
const PAGE = /^[a-z]{1,20}$/;
const BROWSER = /^[A-Za-z]{1,20}(?: \d{1,4}(?:\.\d{1,3})?)?$/;
const SPEEDS = ["ultraBullet", "bullet", "blitz", "rapid", "classical", "daily"];
const SITES = ["chesscom", "lichess"];
const HIGHEST_RATING = 4_000;
const MOST_WEEKS = 520;
const MOST_TIMES = 9_999;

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
const isTimeOrNull = (value) => orNull(value, (ms) => isCount(ms, LONGEST_ANALYSIS_MS));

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
    isValid: ({ isNew, isFirstThisWeek, isFirstThisMonth, weeks, from, language, isPhone, hasExtension, build }) =>
      [isNew, isFirstThisWeek, isFirstThisMonth, isPhone, hasExtension].every(isBoolean) &&
      isCount(weeks, MOST_WEEKS) &&
      isMatch(from, HOST) &&
      isMatch(language, LANGUAGE) &&
      isMatch(build, BUILD),
    record: ({ isNew, isFirstThisWeek, isFirstThisMonth, weeks, from, language, isPhone, hasExtension, build }) => {
      log("visit", { isNew, isFirstThisWeek, isFirstThisMonth, weeks, from, language, isPhone, hasExtension, build });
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
    isValid: ({ message, where, browser = null, build }) =>
      isText(message, LONGEST_MESSAGE) &&
      isMatch(where, PAGE) &&
      orNull(browser, () => isMatch(browser, BROWSER)) &&
      isMatch(build, BUILD),
    record: ({ message, where, browser = null, build }) =>
      log("error", { message, where, browser: browser ?? "unknown", build }),
  },
  analysis: {
    isValid: ({ ms, storyMs = null, leftMs = null }) => [ms, storyMs, leftMs].every(isTimeOrNull),
    record: ({ ms, storyMs = null, leftMs = null }) => {
      log("analysis", { ms, storyMs, leftMs });
      if (ms !== null) recordMetrics({ AnalysisTime: ms });
      else if (leftMs === null) recordMetrics({ AnalysisFailures: 1 });
    },
  },
  feedback: {
    isValid: ({ isUseful, reasons, note, kind, position, move, language, sentence }) =>
      isBoolean(isUseful) &&
      Array.isArray(reasons) &&
      reasons.length <= REASONS.length &&
      reasons.every((reason) => REASONS.includes(reason)) &&
      isText(note, LONGEST_NOTE) &&
      isMatch(kind, NAME) &&
      isMatch(position, POSITION) &&
      orNull(move, () => isMatch(move, MOVE)) &&
      isMatch(language, LANGUAGE) &&
      isText(sentence, LONGEST_SENTENCE),
    record: ({ isUseful, reasons, note, kind, position, move, language, sentence }) => {
      log("feedback", { isUseful, reasons: reasons.join(" "), note, kind, position, move, language, sentence });
      recordMetrics({ UsefulExplanations: isUseful ? 1 : 0 });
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
  const type = Object.hasOwn(REPORTS, report?.type ?? "") ? REPORTS[report.type] : null;
  if (!type?.isValid(report)) return { statusCode: 400 };
  type.record(report);
  return { statusCode: 204 };
}
