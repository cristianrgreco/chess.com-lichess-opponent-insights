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

let written;
let logged;
beforeEach(() => {
  written = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  logged = vi.spyOn(console, "log").mockImplementation(() => {});
});

const recorded = () =>
  written.mock.calls.map(([line]) => {
    const values = JSON.parse(line);
    delete values._aws;
    return values;
  });

test.each([
  [{ type: "card", hasStockfish: true }, { CardsWithStockfish: 1 }],
  [{ type: "card", hasStockfish: false }, { CardsWithStockfish: 0 }],
  [{ type: "analysis", ms: 4200 }, { AnalysisTime: 4200 }],
  [{ type: "analysis", ms: null }, { AnalysisFailures: 1 }],
  [FEEDBACK, { UsefulExplanations: 0 }],
  [{ ...FEEDBACK, isUseful: true, reasons: [], note: "", move: null }, { UsefulExplanations: 1 }],
])("counts %j", async (report, expected) => {
  expect(await send(report)).toEqual({ statusCode: 204 });
  expect(recorded()).toEqual([expected]);
});

test("keeps the feedback, and nothing that wasn't asked for", async () => {
  await send({ ...FEEDBACK, username: "somebody" });

  const [[line]] = logged.mock.calls;
  expect(JSON.parse(line.replace("Feedback: ", ""))).toEqual({ ...FEEDBACK, type: undefined });
  expect(line).not.toContain("somebody");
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
  ["a note that's too long", { body: JSON.stringify({ ...FEEDBACK, note: "a".repeat(281) }) }],
  ["a reason we don't offer", { body: JSON.stringify({ ...FEEDBACK, reasons: ["rude"] }) }],
  ["a position that isn't one", { body: JSON.stringify({ ...FEEDBACK, position: "somebody lost" }) }],
  ["a move that isn't one", { body: JSON.stringify({ ...FEEDBACK, move: "<script>" }) }],
  ["a huge report", { body: JSON.stringify({ ...FEEDBACK, padding: "a".repeat(3000) }) }],
])("turns away %s, and keeps none of it", async (_, event) => {
  expect(await receiveReport(event)).toEqual({ statusCode: 400 });
  expect(written).not.toHaveBeenCalled();
  expect(logged).not.toHaveBeenCalled();
});
