export const THREE_MINUTES = { baseTime: 180_000, increment: 0 };
export const TEN_MINUTES = { baseTime: 600_000, increment: 0 };

export function setBoard({
  username = "MyUser",
  white = "OpponentName",
  black = "MyUser",
  headers = {},
  timeControl = { baseTime: 180_000, increment: 0 },
  speed,
  variant = "chess",
  result = "*",
  line = [],
  isFlipped = true,
} = {}) {
  const seconds = timeControl && (timeControl.baseTime + 40 * timeControl.increment) / 1000;
  const usualSpeed = seconds < 180 ? "bullet" : seconds < 600 ? "blitz" : "rapid";
  window.context = { csrf: "secret", user: username ? { username, email: "me@example.com" } : null };
  let board = document.querySelector("wc-chess-board");
  if (!board) {
    board = document.createElement("wc-chess-board");
    board.hidden = true;
    document.body.append(board);
  }
  board.game ??= { handlers: [], on: (type, handler) => board.game.handlers.push(handler) };
  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join(".");
  Object.assign(board.game, {
    getHeaders: () => ({ White: white, Black: black, Date: today, ...headers }),
    getLine: () => line,
    getOptions: () => ({ flipped: isFlipped }),
    getResult: () => result,
    getVariant: () => variant,
    timeControl: { get: () => timeControl, getType: () => speed ?? (timeControl ? usualSpeed : "blitz") },
  });
  board.game.handlers.forEach((handler) => handler({ type: "Load" }));
}
