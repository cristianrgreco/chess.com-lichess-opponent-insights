import { forget, readStored } from "@/shared/storage.js";

const ACCESS_TOKEN = "lichessAccessToken";
const SHORTEST_USE_MS = 60 * 60 * 1000;

export async function readAccessToken() {
  return JSON.parse(await readStored("sync", ACCESS_TOKEN, null));
}

export const saveAccessToken = (accessToken) =>
  chrome.storage.sync.set({ [ACCESS_TOKEN]: JSON.stringify(accessToken) });

export const forgetAccessToken = () => forget("sync", ACCESS_TOKEN);

export const lastsLongEnough = ({ expiresAt }) => expiresAt - Date.now() >= SHORTEST_USE_MS;
