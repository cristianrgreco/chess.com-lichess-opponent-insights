import { readStored, store } from "@/shared/storage.js";

const OWN_USERNAME = "chesscomUsername";

export const readOwnUsername = (fallback = null) => readStored("local", OWN_USERNAME, fallback);
export const storeOwnUsername = (username) => store("local", OWN_USERNAME, username);
