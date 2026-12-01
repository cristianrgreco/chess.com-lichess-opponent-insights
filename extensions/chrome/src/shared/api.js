const API = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

export class ApiError extends Error {
  constructor(status) {
    super(`API request failed with status ${status}`);
    this.status = status;
  }
}

export function fetchUserAnalytics(platform, opponent, opponentColour, gameType, accessToken, signal) {
  const params = new URLSearchParams({ platform, username: opponent, gameType, colour: opponentColour });
  const options = { signal };
  if (accessToken) {
    options.headers = { Authorization: `Bearer ${accessToken}` };
  }

  return fetch(`${API}/user-analytics?${params}`, options).then(toJsonOrReject);
}

export function fetchOpponentNotes(user, opponent, signal) {
  const params = new URLSearchParams({ username: user, opponentName: opponent });
  return fetch(`${API}/opponent-notes?${params}`, { signal }).then(toJsonOrReject);
}

export function saveOpponentNotes(user, opponent, notes) {
  return fetch(`${API}/opponent-notes`, {
    method: "POST",
    body: JSON.stringify({
      username: user,
      opponentName: opponent,
      notes,
    }),
  }).then(okOrReject);
}

function okOrReject(response) {
  return response.ok ? response : Promise.reject(new ApiError(response.status));
}

function toJsonOrReject(response) {
  return response.ok ? response.json() : Promise.reject(new ApiError(response.status));
}
