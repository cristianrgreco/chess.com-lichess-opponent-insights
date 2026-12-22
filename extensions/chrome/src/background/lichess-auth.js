const LICHESS_URL = "https://lichess.org";
const CLIENT_ID = "chess-analytics.com";
const ACCESS_TOKEN_STORAGE_KEY = "lichessAccessToken";

const ANSWERS = {
  GET_LICHESS_ACCESS_TOKEN: findAccessToken,
  AUTH_LICHESS: signIn,
  CLEAR_LICHESS_ACCESS_TOKEN: clearAccessToken,
};

export function answerSignInRequests() {
  chrome.runtime.onMessage.addListener(({ action, payload }, sender, sendResponse) => {
    if (!Object.hasOwn(ANSWERS, action)) return undefined;
    ANSWERS[action](payload).then(sendResponse, (err) => {
      console.error(`Couldn't answer ${action}`, err);
      sendResponse({});
    });
    return true;
  });
}

async function findAccessToken() {
  const accessToken = await loadAccessToken();
  return accessToken && !shouldRefreshAuthToken(accessToken.expiresAt)
    ? { accessToken }
    : { expired: accessToken !== undefined };
}

async function signIn({ user }) {
  const accessToken = await requestAccessToken({ user });
  await saveAccessToken(accessToken);
  return { accessToken };
}

async function clearAccessToken() {
  await chrome.storage.sync.remove(ACCESS_TOKEN_STORAGE_KEY);
  return {};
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
    expiresAt: Date.now() + responseJson["expires_in"] * 1000,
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
