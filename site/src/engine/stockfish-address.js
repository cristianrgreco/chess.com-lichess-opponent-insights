const STOCKFISH = "/engine/stockfish-19-lite-single";

export const SCRIPT = `${STOCKFISH}.js`;
export const WASM = `${STOCKFISH}.wasm`;
export const WASM_BYTES = 1_845_971;

export const workerConstants = { STOCKFISH_SCRIPT: JSON.stringify(SCRIPT) };
