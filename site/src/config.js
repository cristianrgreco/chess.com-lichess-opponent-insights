export const IS_LOCAL = import.meta.env.DEV;
export const SENDS_REPORTS = !IS_LOCAL && import.meta.env.MODE !== "test";
export const ENGINE_LICENCE = "/engine/LICENSE.txt";
export const ENGINE_SOURCE = "https://github.com/nmrugg/stockfish.js/tree/v19.0.2";
export const PEOPLE_LICENCE = "/people/LICENSE.txt";
export const PEOPLE_SOURCE = "https://github.com/CSSLab/maia-chess";

const REPO = "https://github.com/cristianrgreco/chess.com-lichess-opponent-insights";
export const SOURCE_URL = REPO;
export const ISSUES_URL = `${REPO}/issues`;
export const POLICY_URL = `${REPO}/blob/main/PRIVACY.md`;
export const STORE_URL =
  "https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg";
export const REVIEWS_URL = `${STORE_URL}/reviews`;
export const SUPPORT_URL = `${STORE_URL}/support`;
