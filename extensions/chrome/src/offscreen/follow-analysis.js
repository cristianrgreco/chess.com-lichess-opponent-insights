const FIRST_READ = 0.2;
const SMALLEST_REPORT = 0.01;
const FEWEST_POSITIONS = 20_000;

export function followAnalysis(onProgress) {
  let last = null;
  return ({ phase, read, total, checking: { length: checking } = [], done, looked }) => {
    if (phase === "complete") onProgress({ ...last, share: 1 });
    if (phase !== "reading") return;
    const share = checking > 0 ? FIRST_READ + (1 - FIRST_READ) * done : (FIRST_READ * read) / total;
    const isNews =
      checking !== last?.checking || share - last.share >= SMALLEST_REPORT || looked - last.looked >= FEWEST_POSITIONS;
    if (!isNews) return;
    last = { read, total, checking, share, looked };
    onProgress(last);
  };
}
