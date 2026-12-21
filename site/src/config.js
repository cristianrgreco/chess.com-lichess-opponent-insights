export const NAME = "Chess.com/Lichess Opponent Insights";
export const IS_TRIAL = import.meta.env.DEV || import.meta.env.MODE === "trial";
export const SENDS_REPORTS = !IS_TRIAL && import.meta.env.MODE !== "test";
export const ENGINE_LICENCE = "/engine/LICENSE.txt";
export const ENGINE_SOURCE = "https://github.com/nmrugg/stockfish.js/tree/v19.0.2";

const REPO = "https://github.com/cristianrgreco/chess.com-lichess-opponent-insights";
export const SOURCE_URL = REPO;
export const ISSUES_URL = `${REPO}/issues`;
export const POLICY_URL = `${REPO}/blob/main/PRIVACY.md`;
export const STORE_URL =
  "https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg";
