import { recordMetrics } from "../../api/src/core/metrics.js";

const LONGEST_REPORT = 2_048;
const LONGEST_ANALYSIS_MS = 600_000;
const LONGEST_NOTE = 280;
const LONGEST_SENTENCE = 400;
const REASONS = ["wrong", "unclear", "obvious", "notTheReason", "somethingElse"];
const POSITION = /^[pnbrqkPNBRQK1-8/]{15,71} [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d{1,3} \d{1,3}$/;
const MOVE = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
const NAME = /^[A-Za-z]{1,40}$/;
const LANGUAGE = /^[a-z]{2}$/;

const isBoolean = (value) => typeof value === "boolean";
const isText = (value, longest) => typeof value === "string" && value.length <= longest;
const isMatch = (value, pattern) => typeof value === "string" && pattern.test(value);
const orNull = (value, isValid) => value === null || isValid(value);

const REPORTS = {
  card: {
    isValid: ({ hasStockfish }) => isBoolean(hasStockfish),
    record: ({ hasStockfish }) => recordMetrics({ CardsWithStockfish: hasStockfish ? 1 : 0 }),
  },
  analysis: {
    isValid: ({ ms }) => orNull(ms, () => Number.isInteger(ms) && ms >= 0 && ms <= LONGEST_ANALYSIS_MS),
    record: ({ ms }) => recordMetrics(ms === null ? { AnalysisFailures: 1 } : { AnalysisTime: ms }),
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
      const feedback = { isUseful, reasons, note, kind, position, move, language, sentence };
      console.log(`Feedback: ${JSON.stringify(feedback)}`);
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
