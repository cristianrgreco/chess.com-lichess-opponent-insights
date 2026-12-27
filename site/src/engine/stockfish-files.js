import { download, DownloadError } from "./download.js";
import { SCRIPT, WASM, WASM_BYTES } from "./stockfish-address.js";

const LONGEST_DOWNLOAD_MS = 120_000;
const SHOWN_AFTER_MS = 300;

let stockfish = null;

async function ask(address) {
  const response = await fetch(address, { priority: "low", signal: AbortSignal.timeout(LONGEST_DOWNLOAD_MS) });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response;
}

function readCounting({ body }, onReceived) {
  let received = 0;
  const counted = new TransformStream({
    transform(chunk, controller) {
      received += chunk.length;
      onReceived(received);
      controller.enqueue(chunk);
    },
  });
  return new Response(body.pipeThrough(counted), { headers: { "Content-Type": "application/wasm" } }).blob();
}

async function downloadFiles() {
  let share = 0;
  let isShown = false;
  const show = () => download.set({ share, isReady: false });
  const timer = setTimeout(() => {
    isShown = true;
    show();
  }, SHOWN_AFTER_MS);
  try {
    await (await ask(SCRIPT)).blob();
    const wasm = await readCounting(await ask(WASM), (received) => {
      share = Math.min(1, received / WASM_BYTES);
      if (isShown) show();
    });
    download.set({ share: null, isReady: true });
    return wasm;
  } catch (err) {
    download.set({ share: null, isReady: false });
    throw new DownloadError(err.message);
  } finally {
    clearTimeout(timer);
  }
}

export function downloadStockfish() {
  stockfish ??= downloadFiles().catch((err) => {
    stockfish = null;
    throw err;
  });
  return stockfish;
}

export const prepareStockfish = () => downloadStockfish().catch(() => {});
