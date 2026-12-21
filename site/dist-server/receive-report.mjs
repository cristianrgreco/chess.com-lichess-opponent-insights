// ../api/src/core/metrics.js
var NAMESPACE = "chess-analytics-prod";
var METRICS = {
	ChesscomLookupTime: "Milliseconds",
	LichessLookupTime: "Milliseconds",
	ChesscomFailures: "Count",
	LichessFailures: "Count",
	RejectedLookups: "Count",
	CardsWithStockfish: "None",
	AnalysisTime: "Milliseconds",
	AnalysisFailures: "Count",
	UsefulExplanations: "None"
};
function recordMetrics(values) {
	const names = Object.keys(values);
	const unknown = names.filter((name) => !(name in METRICS));
	if (unknown.length > 0) throw new Error(`Not in METRICS: ${unknown.join(", ")}`);
	const metrics = names.map((name) => ({
		Name: name,
		Unit: METRICS[name]
	}));
	const line = {
		_aws: {
			Timestamp: Date.now(),
			CloudWatchMetrics: [{
				Namespace: NAMESPACE,
				Dimensions: [[]],
				Metrics: metrics
			}]
		},
		...values
	};
	process.stdout.write(`${JSON.stringify(line)}\n`);
}
// server/receive-report.js
var LONGEST_REPORT = 2048;
var LONGEST_ANALYSIS_MS = 6e5;
var LONGEST_NOTE = 280;
var LONGEST_SENTENCE = 400;
var REASONS = [
	"wrong",
	"unclear",
	"obvious",
	"notTheReason",
	"somethingElse"
];
var POSITION = /^[pnbrqkPNBRQK1-8/]{15,71} [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d{1,3} \d{1,3}$/;
var MOVE = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
var NAME = /^[A-Za-z]{1,40}$/;
var LANGUAGE = /^[a-z]{2}$/;
var isBoolean = (value) => typeof value === "boolean";
var isText = (value, longest) => typeof value === "string" && value.length <= longest;
var isMatch = (value, pattern) => typeof value === "string" && pattern.test(value);
var orNull = (value, isValid) => value === null || isValid(value);
var REPORTS = {
	card: {
		isValid: ({ hasStockfish }) => isBoolean(hasStockfish),
		record: ({ hasStockfish }) => recordMetrics({ CardsWithStockfish: hasStockfish ? 1 : 0 })
	},
	analysis: {
		isValid: ({ ms }) => orNull(ms, () => Number.isInteger(ms) && ms >= 0 && ms <= LONGEST_ANALYSIS_MS),
		record: ({ ms }) => recordMetrics(ms === null ? { AnalysisFailures: 1 } : { AnalysisTime: ms })
	},
	feedback: {
		isValid: ({ isUseful, reasons, note, kind, position, move, language, sentence }) => isBoolean(isUseful) && Array.isArray(reasons) && reasons.length <= REASONS.length && reasons.every((reason) => REASONS.includes(reason)) && isText(note, LONGEST_NOTE) && isMatch(kind, NAME) && isMatch(position, POSITION) && orNull(move, () => isMatch(move, MOVE)) && isMatch(language, LANGUAGE) && isText(sentence, LONGEST_SENTENCE),
		record: ({ isUseful, reasons, note, kind, position, move, language, sentence }) => {
			console.log(`Feedback: ${JSON.stringify({
				isUseful,
				reasons,
				note,
				kind,
				position,
				move,
				language,
				sentence
			})}`);
			recordMetrics({ UsefulExplanations: isUseful ? 1 : 0 });
		}
	}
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
async function receiveReport(event) {
	const report = readReport(event);
	const type = Object.hasOwn(REPORTS, report?.type ?? "") ? REPORTS[report.type] : null;
	if (!type?.isValid(report)) return { statusCode: 400 };
	type.record(report);
	return { statusCode: 204 };
}
export { receiveReport };
