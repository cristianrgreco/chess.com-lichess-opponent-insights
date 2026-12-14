export const percent = (share) => `${Math.round(share * 100)}%`;

export const clockTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

export const secondsPerMove = (seconds) => `${seconds < 9.5 ? Number(seconds.toFixed(1)) : Math.round(seconds)}s`;

export const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;
