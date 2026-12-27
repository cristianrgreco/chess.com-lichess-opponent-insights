const FIRST_READ = 0.2;
const SMALLEST_REPORT = 0.01;

export function followAnalysis(onProgress) {
  let last = null;
  return ({ phase, read, total, checking: { length: checking } = [], done }) => {
    if (phase === "complete") onProgress({ ...last, share: 1 });
    if (phase !== "reading") return;
    const share = checking > 0 ? FIRST_READ + (1 - FIRST_READ) * done : (FIRST_READ * read) / total;
    if (last && checking === last.checking && share - last.share < SMALLEST_REPORT) return;
    last = { read, total, checking, share };
    onProgress(last);
  };
}
