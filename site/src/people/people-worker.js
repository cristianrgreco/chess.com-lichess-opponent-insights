import { guessMoves } from "@insights/people/guess-moves.js";
import { readNetwork } from "@insights/people/weights.js";
import { DownloadError } from "@/engine/download.js";

const networks = new Map();

async function download(address) {
  try {
    const response = await fetch(address, { priority: "low" });
    if (!response.ok) throw new Error(`${address} answered ${response.status}`);
    return await response.arrayBuffer();
  } catch (err) {
    throw new DownloadError(err.message);
  }
}

const load = async (address) => readNetwork(new Uint8Array(await download(address)));

function networkFrom(address) {
  if (!networks.has(address)) {
    const loading = load(address);
    networks.set(address, loading);
    loading.catch(() => networks.delete(address));
  }
  return networks.get(address);
}

self.addEventListener("message", async ({ data: { id, address, positions } }) => {
  try {
    const network = await networkFrom(address);
    self.postMessage({ id, guesses: positions && guessMoves(network, positions) });
  } catch (err) {
    self.postMessage({ id, problem: err.message, isDownload: err instanceof DownloadError });
  }
});
