export const NAME = "Chess.com/Lichess Opponent Insights";
export const IS_TRIAL = import.meta.env.DEV || import.meta.env.MODE === "trial";
export const SENDS_REPORTS = !IS_TRIAL && import.meta.env.MODE !== "test";
export const ENGINE_LICENCE = "/engine/LICENSE.txt";
export const ENGINE_SOURCE = "https://github.com/nmrugg/stockfish.js/tree/v19.0.2";
