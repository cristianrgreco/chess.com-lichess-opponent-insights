import { expectValidAnalytics } from "../support/expect-valid-analytics.js";
import { unlikelyUsername } from "./unlikely-username.js";

const API_URL = process.env.API_URL?.replace(/\/$/, "");
const authorisation = process.env.LICHESS_PAT ? `Bearer ${process.env.LICHESS_PAT}` : undefined;

async function get(path, headers = {}) {
  const response = await fetch(`${API_URL}${path}`, { headers: { Origin: "https://lichess.org", ...headers } });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : undefined };
}

describe.skipIf(!API_URL)("deployed API (needs API_URL)", () => {
  test("should return Chess.com analytics", async () => {
    const response = await get(
      "/user-analytics?platform=chesscom&username=leanbeansteenmachine&gameType=blitz&colour=white",
    );

    expect(response.status).toEqual(200);
    expect(response.headers.get("access-control-allow-origin")).toEqual("*");
    expect(response.headers.get("cache-control")).toEqual("private, max-age=30");
    expectValidAnalytics(response.body);
  });

  test("should return 404 for a Chess.com player that does not exist", async () => {
    const response = await get(
      `/user-analytics?platform=chesscom&username=${unlikelyUsername()}&gameType=blitz&colour=white`,
    );

    expect(response.status).toEqual(404);
    expect(response.headers.get("cache-control")).toEqual("no-store");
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
});
