const LICHESS_URL = "https://lichess.org";
const CLIENT_ID = "chess-analytics.com";
const ACCESS_TOKEN_STORAGE_KEY = "lichessAccessToken";

chrome.runtime.onConnect.addListener((port) => {
  port.onMessage.addListener((message) => {
    if (message.action === "GET_LICHESS_ACCESS_TOKEN") {
      handleGetLichessAccessToken(port);
    } else if (message.action === "AUTH_LICHESS") {
      handleAuthLichess(port, message);
    } else if (message.action === "CLEAR_LICHESS_ACCESS_TOKEN") {
      handleClearLichessAccessToken();
    }
  });
});

async function handleGetLichessAccessToken(port) {
  console.log("Check for existing Lichess access token");
  const accessTokenFromStorage = await loadAccessToken();
  if (accessTokenFromStorage && !shouldRefreshAuthToken(accessTokenFromStorage.expiresAt)) {
    console.log("Returning Lichess access token from cache");
    port.postMessage({ action: "GET_LICHESS_ACCESS_TOKEN", payload: accessTokenFromStorage });
  } else {
    console.log("Lichess authorisation required");
    port.postMessage({ action: "GET_LICHESS_ACCESS_TOKEN", payload: undefined });
  }
}

async function handleAuthLichess(port, message) {
  console.log("Requesting new Lichess access token");
  try {
    const accessToken = await requestAccessToken(message.payload);
    console.log("Requested new Lichess access token");
    await saveAccessToken(accessToken);
    port.postMessage({ action: "AUTH_LICHESS", payload: accessToken });
  } catch (err) {
    console.error(`Failed to request new Lichess access token: ${err}`);
    port.postMessage({ action: "AUTH_LICHESS", payload: undefined, error: String(err) });
  }
}

async function handleClearLichessAccessToken() {
  console.log("Clearing Lichess access token");
  await chrome.storage.sync.remove(ACCESS_TOKEN_STORAGE_KEY);
}

async function loadAccessToken() {
  try {
    const accessToken = await chrome.storage.sync.get(ACCESS_TOKEN_STORAGE_KEY);
    if (accessToken?.[ACCESS_TOKEN_STORAGE_KEY]) {
      return JSON.parse(accessToken[ACCESS_TOKEN_STORAGE_KEY]);
    }
  } catch (err) {
    console.warn("Unexpected error when loading access token: ", err);
  }
}

function saveAccessToken(accessToken) {
  return chrome.storage.sync.set({ [ACCESS_TOKEN_STORAGE_KEY]: JSON.stringify(accessToken) });
}

export function shouldRefreshAuthToken(expiresAt) {
  const timeRemainingMins = Math.floor((expiresAt - Date.now()) / 1000 / 60);
  return !(timeRemainingMins >= 60);
}

/**
 * OAuth 2.0 authorisation code flow with PKCE: https://lichess.org/api#tag/OAuth
 */
export async function requestAccessToken({ user }) {
  const codeVerifier = randomString(64);
  const state = randomString(16);
  const redirectUri = chrome.identity.getRedirectURL();
  const oauthRequestParams = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: await createCodeChallenge(codeVerifier),
    username: user,
    state,
  });

  const responseUrl = await chrome.identity.launchWebAuthFlow({
    url: `${LICHESS_URL}/oauth?${oauthRequestParams}`,
    interactive: true,
  });
  if (!responseUrl) {
    throw new Error("OAuth request was cancelled");
  }

  const responseUrlParams = new URL(responseUrl).searchParams;
  if (responseUrlParams.has("error")) {
    const error = responseUrlParams.get("error");
    const errorDescription = responseUrlParams.get("error_description");
    throw new Error(`OAuth request auth code response failed with error ${error}: ${errorDescription}`);
  }
  if (responseUrlParams.get("state") !== state) {
    throw new Error("OAuth request auth code response state does not match");
  }

  const response = await fetch(`${LICHESS_URL}/api/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: responseUrlParams.get("code"),
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
      client_id: CLIENT_ID,
    }),
  });
  const responseJson = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      `OAuth obtain access token response failed with status ${response.status}: ${responseJson.error} ${responseJson.error_description}`,
    );
  }

  return {
    value: responseJson["access_token"],
    expiresAt: Date.now() + responseJson["expires_in"] * 1000, // `expires_in` is in seconds
  };
}

export async function createCodeChallenge(codeVerifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  return base64UrlEncode(new Uint8Array(digest));
}

function randomString(numberOfBytes) {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(numberOfBytes)));
}

function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
