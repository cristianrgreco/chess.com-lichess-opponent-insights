import { expectValidAnalytics, unlikelyUsername } from "./invariants.js";

/*
 * Smoke tests for the deployed API, e.g. after a deployment:
 *
 *   API_URL=https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod npm run test:live -- deployed-api
 */
const API_URL = process.env.API_URL?.replace(/\/$/, "");
const authorisation = process.env.LICHESS_PAT ? `Bearer ${process.env.LICHESS_PAT}` : undefined;

async function get(path, headers = {}) {
  const response = await fetch(`${API_URL}${path}`, { headers: { Origin: "https://lichess.org", ...headers } });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : undefined };
}

describe.skipIf(!API_URL)("deployed API", () => {
  test("should return Chess.com analytics", async () => {
    const response = await get(
      "/user-analytics?platform=chesscom&username=leanbeansteenmachine&gameType=blitz&colour=white",
    );

    expect(response.status).toEqual(200);
    expect(response.headers.get("access-control-allow-origin")).toEqual("*");
    expectValidAnalytics(response.body);
  });

  test("should return 404 for a Chess.com player that does not exist", async () => {
    const response = await get(
      `/user-analytics?platform=chesscom&username=${unlikelyUsername()}&gameType=blitz&colour=white`,
    );

    expect(response.status).toEqual(404);
  });

  test("should return 400 for invalid parameters", async () => {
    const response = await get(
      "/user-analytics?platform=chesscom&username=leanbeansteenmachine&gameType=blitz&colour=red",
    );

    expect(response.status).toEqual(400);
  });

  test("should return 401 for Lichess without an access token", async () => {
    const response = await get("/user-analytics?platform=lichess&username=thibault&gameType=blitz&colour=white");

    expect(response.status).toEqual(401);
  });

  test.runIf(authorisation)("should return Lichess analytics", async () => {
    const response = await get("/user-analytics?platform=lichess&username=thibault&gameType=blitz&colour=white", {
      Authorization: authorisation,
    });

    expect(response.status).toEqual(200);
    expectValidAnalytics(response.body);
  });

  test("should read and write opponent notes", async () => {
    // Always writes the same item, reserved for this test
    const notes = `Smoke test ${new Date().toISOString()}`;
    const saved = await fetch(`${API_URL}/opponent-notes`, {
      method: "POST",
      body: JSON.stringify({ username: "ci-smoke-test", opponentName: "ci-smoke-test", notes }),
    });
    expect(saved.status).toEqual(200);

    const response = await get("/opponent-notes?username=ci-smoke-test&opponentName=ci-smoke-test");

    expect(response.status).toEqual(200);
    expect(response.body).toEqual({ notes });
  });
});

test.runIf(!API_URL)("API_URL is not set: skipping the deployed API tests", () => {});
