import { createStore } from "./create-store.js";

export const download = createStore({ share: null, isReady: false });

export class DownloadError extends Error {
  name = "DownloadError";
}

export const engineProblemOf = (err) => (err instanceof DownloadError ? "download" : "engine");
