import { SCRIPT, WASM } from "./stockfish-address.js";

const LONGEST_DOWNLOAD_MS = 120_000;

let stockfish = null;

async function download(address) {
  const response = await fetch(address, { priority: "low", signal: AbortSignal.timeout(LONGEST_DOWNLOAD_MS) });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response.blob();
}

async function downloadFiles() {
  await download(SCRIPT);
  return download(WASM);
}

export function downloadStockfish() {
  stockfish ??= downloadFiles().catch((err) => {
    stockfish = null;
    throw err;
  });
  return stockfish;
}

export const prepareStockfish = () => downloadStockfish().catch(() => {});
