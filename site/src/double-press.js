export const DOUBLE_TAP_MS = 500;
const SAME_PLACE_PX = 40;

let isTouch = false;
let lastTap = null;

const isSameTap = (one, other) =>
  other.timeStamp - one.timeStamp < DOUBLE_TAP_MS &&
  Math.hypot(other.clientX - one.clientX, other.clientY - one.clientY) < SAME_PLACE_PX;

export function notePointer({ pointerType }) {
  isTouch = pointerType === "touch";
}

export const isFromKeyboard = ({ detail }) => detail === 0;

export function isSecondPress({ detail, timeStamp, clientX, clientY }) {
  if (detail !== 1 || !isTouch) return detail > 1;
  const tap = { timeStamp, clientX, clientY };
  if (lastTap && isSameTap(lastTap, tap)) return true;
  lastTap = tap;
  return false;
}
