import { isInstalled } from "@/shared/installed.js";

const API = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

export class ApiError extends Error {
  constructor(status) {
    super(`API request failed with status ${status}`);
    this.status = status;
  }
}

export async function fetchUserAnalytics(platform, opponent, opponentColour, gameType, accessToken, signal) {
  if (!(await isInstalled())) throw new Error("The extension was turned off or removed");

  const params = new URLSearchParams({ platform, username: opponent, gameType, colour: opponentColour });
  const options = { signal };
  if (accessToken) {
    options.headers = { Authorization: `Bearer ${accessToken}` };
  }

  return fetch(`${API}/user-analytics?${params}`, options).then(toJsonOrReject);
}

function toJsonOrReject(response) {
  return response.ok ? response.json() : Promise.reject(new ApiError(response.status));
}
