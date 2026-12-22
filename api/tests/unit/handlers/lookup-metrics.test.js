import { vi } from "vitest";
import { recordLookup } from "@/handlers/lookup-metrics.js";

let written;
beforeEach(() => {
  written = vi.spyOn(process.stdout, "write").mockReturnValue(true);
});

function recorded(params, answer) {
  recordLookup({ username: "somebody", ...params }, { ms: 1500, ...answer });
  return written.mock.calls.map(([line]) => {
    const values = JSON.parse(line);
    delete values._aws;
    return values;
  });
}

test.each([
  ["chesscom", 200, { ChesscomLookupTime: 1500, ChesscomFailures: 0 }],
  ["lichess", 200, { LichessLookupTime: 1500, LichessFailures: 0 }],
  ["chesscom", 502, { ChesscomFailures: 1 }],
  ["lichess", 429, { LichessFailures: 1 }],
  ["lichess", 504, { LichessFailures: 1 }],
  ["chesscom", "error", { ChesscomFailures: 1 }],
  ["chesscom", 404, { RejectedLookups: 1 }],
  ["chesscom", 400, { RejectedLookups: 1 }],
])("counts a %s lookup answered with %s", (platform, status, expected) => {
  expect(recorded({ platform }, { status })).toEqual([expected]);
});

test.each([
  ["a site we don't know", { platform: "chess24" }, 400],
  ["a site named after something that every object has", { platform: "constructor" }, 400],
  ["a player who isn't signed in to Lichess", { platform: "lichess" }, 401],
  ["the live tests", { platform: "chesscom", username: "Hikaru" }, 200],
  ["the live tests' missing player", { platform: "chesscom", username: "no_such_user_123" }, 404],
])("leaves out %s", (_, params, status) => {
  expect(recorded(params, { status })).toEqual([]);
});

test("never records who was looked up", () => {
  recorded({ platform: "chesscom", username: "SomebodyElse" }, { status: 200 });

  expect(written.mock.calls.flat().join("")).not.toContain("SomebodyElse");
});
