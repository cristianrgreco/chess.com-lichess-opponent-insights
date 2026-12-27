const ENOUGH_TO_TELL = 50_000;
const FAST_BYTES_PER_MS = 500;

const speedOf = ({ transferSize, responseStart, responseEnd }) =>
  transferSize / Math.max(1, responseEnd - responseStart);

export const isConnectionFast = () =>
  performance
    .getEntriesByType("resource")
    .some((file) => file.transferSize > ENOUGH_TO_TELL && speedOf(file) > FAST_BYTES_PER_MS);
