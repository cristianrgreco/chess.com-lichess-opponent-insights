const [SCRIPT, WASM] = ["js", "wasm"].map((type) => `/engine/stockfish-19-lite-single.${type}`);
const LONGEST_DOWNLOAD_MS = 120_000;

let files = null;

async function download(address) {
  const response = await fetch(address, { priority: "low", signal: AbortSignal.timeout(LONGEST_DOWNLOAD_MS) });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response.blob();
}

async function downloadFiles() {
  await download(SCRIPT);
  return { script: SCRIPT, wasm: await download(WASM) };
}

export function downloadStockfish() {
  files ??= downloadFiles().catch((err) => {
    files = null;
    throw err;
  });
  return files;
}

export const prepareStockfish = () => downloadStockfish().catch(() => {});
