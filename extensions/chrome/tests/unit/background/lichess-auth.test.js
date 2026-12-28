// @vitest-environment node
import { createHash } from "node:crypto";
import { vi } from "vitest";
import { answerSignInRequests, createCodeChallenge, requestAccessToken } from "@/background/lichess-auth.js";
import { createStorageArea } from "../chrome-storage.js";

const REDIRECT_URL = "https://extension-id.chromiumapp.org/";

const storage = createStorageArea();

vi.stubGlobal("chrome", {
  runtime: { onMessage: { addListener: vi.fn() } },
  identity: { getRedirectURL: () => REDIRECT_URL, launchWebAuthFlow: vi.fn() },
  storage: { sync: storage },
});

answerSignInRequests();
const [[listener]] = chrome.runtime.onMessage.addListener.mock.calls;
const ask = (message) => new Promise((resolve) => expect(listener(message, {}, resolve)).toBe(true));

beforeEach(async () => {
  await storage.remove("lichessAccessToken");
  vi.stubGlobal("fetch", vi.fn());
});

function authoriseWith(params = {}) {
  chrome.identity.launchWebAuthFlow.mockImplementation(async ({ url }) => {
    const state = new URL(url).searchParams.get("state");
    return `${REDIRECT_URL}?${new URLSearchParams({ code: "auth-code", state, ...params })}`;
  });
}

function tokenResponse(status, body) {
  fetch.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe("PKCE", () => {
  test("creates the code challenge as the unpadded base64url SHA-256 of the verifier", async () => {
    const verifier = "dBjftJeZ4CVP-mJ0kBXWO2u-pYp0f6AS4p7qpQAh5UQ";
    const expected = createHash("sha256").update(verifier).digest("base64url");

    expect(expected).toEqual("a2PqqrD2redkI8sdRzckjucNCoAthJtwoMTSpk8_1ek");
    expect(await createCodeChallenge(verifier)).toEqual(expected);
  });

  test("uses a new random verifier and state for every request", async () => {
    authoriseWith();
    tokenResponse(200, { access_token: "token", expires_in: 3600 });

    await requestAccessToken({ user: "user" });
    await requestAccessToken({ user: "user" });

    const [first, second] = chrome.identity.launchWebAuthFlow.mock.calls.map(([{ url }]) => new URL(url).searchParams);
    expect(first.get("code_challenge")).not.toEqual(second.get("code_challenge"));
    expect(first.get("state")).not.toEqual(second.get("state"));

    const verifiers = fetch.mock.calls.map(([, { body }]) => body.get("code_verifier"));
    expect(verifiers[0]).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(await createCodeChallenge(verifiers[0])).toEqual(first.get("code_challenge"));
  });
});

describe("requesting an access token", () => {
  test("exchanges the authorisation code for an access token", async () => {
    authoriseWith();
    tokenResponse(200, { access_token: "token", expires_in: 3600 });
    const before = Date.now();

    const accessToken = await requestAccessToken({ user: "user" });

    expect(accessToken.value).toEqual("token");
    expect(accessToken.expiresAt).toBeGreaterThanOrEqual(before + 3600 * 1000);
    const authUrl = new URL(chrome.identity.launchWebAuthFlow.mock.lastCall[0].url);
    expect(authUrl.origin + authUrl.pathname).toEqual("https://lichess.org/oauth");
    expect(authUrl.searchParams.get("username")).toEqual("user");
    const [tokenUrl, { body }] = fetch.mock.lastCall;
    expect(tokenUrl).toEqual("https://lichess.org/api/token");
    expect(body.get("code")).toEqual("auth-code");
    expect(body.get("redirect_uri")).toEqual(REDIRECT_URL);
  });

  test("fails when the user closes the authorisation window", async () => {
    chrome.identity.launchWebAuthFlow.mockRejectedValue(new Error("The user did not approve access."));

    await expect(requestAccessToken({ user: "user" })).rejects.toThrow("The user did not approve access.");
  });

  test("fails when Lichess returns an error", async () => {
    authoriseWith({ error: "access_denied", error_description: "denied" });

    await expect(requestAccessToken({ user: "user" })).rejects.toThrow("access_denied: denied");
  });

  test("fails when the state doesn't match", async () => {
    chrome.identity.launchWebAuthFlow.mockResolvedValue(`${REDIRECT_URL}?code=auth-code&state=forged`);

    await expect(requestAccessToken({ user: "user" })).rejects.toThrow("state does not match");
    expect(fetch).not.toHaveBeenCalled();
  });

  test("fails when the token exchange fails", async () => {
    authoriseWith();
    tokenResponse(400, { error: "invalid_grant", error_description: "bad code" });

    await expect(requestAccessToken({ user: "user" })).rejects.toThrow("status 400: invalid_grant bad code");
  });
});

describe("messages", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));

  test("stores and returns a new access token", async () => {
    authoriseWith();
    tokenResponse(200, { access_token: "token", expires_in: 3600 });

    const { accessToken } = await ask({ action: "AUTH_LICHESS", payload: { user: "user" } });

    expect(accessToken).toEqual({ value: "token", expiresAt: expect.any(Number) });
    expect(storage.items).toEqual({ lichessAccessToken: JSON.stringify(accessToken) });
  });

  test("answers without an access token when authorisation fails", async () => {
    chrome.identity.launchWebAuthFlow.mockRejectedValue(new Error("The user did not approve access."));

    expect(await ask({ action: "AUTH_LICHESS", payload: { user: "user" } })).toEqual({});
    expect(storage.items).toEqual({});
  });

  test("answers without an access token when it can't be stored", async () => {
    authoriseWith();
    tokenResponse(200, { access_token: "token", expires_in: 3600 });
    vi.spyOn(storage, "set").mockRejectedValueOnce(new Error("Storage is not available"));

    expect(await ask({ action: "AUTH_LICHESS", payload: { user: "user" } })).toEqual({});
  });

  test("leaves other messages to other listeners", () => {
    expect(listener({ action: "FIND_POSTGAME_CARD" }, {}, () => {})).toBeUndefined();
  });
});
