import fs from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { fetchAnalytics as fetchChesscomAnalytics } from "@/analytics/chesscom/fetch-analytics.js";
import { fetchAnalytics as fetchLichessAnalytics } from "@/analytics/lichess/fetch-analytics.js";
import { createI18n } from "../../chrome-messages.js";
import { siteResponse } from "../../support/site-responses.js";

vi.stubGlobal("chrome", { i18n: createI18n("en") });
const { summarise } = await import("@/shared/summary.js");

const readJson = (file) =>
  JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "e2e", "data", file), "utf8"));

const rounded = (value) =>
  JSON.parse(JSON.stringify(value, (key, each) => (typeof each === "number" ? Number(each.toFixed(9)) : each)));

function serve(analytics) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    const { status = 200, contentType, body } = siteResponse(url, analytics);
    return new Response(body, { status, headers: { "Content-Type": contentType } });
  });
}

test.each([
  ["lichess-analytics.json", fetchLichessAnalytics],
  ["chesscom-analytics.json", fetchChesscomAnalytics],
])("turns %s into site responses that the extension reads back the same", async (file, fetchAnalytics) => {
  const analytics = readJson(file);
  serve(analytics);

  const fetched = await fetchAnalytics("OpponentName", "blitz", "white");

  expect(rounded(summarise(fetched))).toEqual(rounded(summarise(analytics)));
});
