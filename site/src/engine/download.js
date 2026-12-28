import { createStore } from "./create-store.js";

export const download = createStore({ share: null, isReady: false });

export class DownloadError extends Error {
  name = "DownloadError";
}

export class CannotRunError extends Error {
  name = "CannotRunError";
}

export const engineProblemOf = (err) => (err instanceof DownloadError ? "download" : "engine");
