export const DOUBLE_TAP_MS = 500;
const TOO_SOON_MS = 1000;
const SAME_PLACE_PX = 40;
const FOR_GOOD = ["skip", "showAnswer"];

let isTouch = false;
let last = null;

export function notePointer({ pointerType }) {
  isTouch = pointerType === "touch";
}

export const isFromKeyboard = ({ detail }) => detail === 0;

const isSamePlace = (one, other) =>
  Math.hypot(other.clientX - one.clientX, other.clientY - one.clientY) < SAME_PLACE_PX;

function shortestWait({ action, isTouch }) {
  if (FOR_GOOD.includes(action) && action !== last.action) return TOO_SOON_MS;
  return isTouch && last.isTouch ? DOUBLE_TAP_MS : 0;
}

export function isSecondPress(event, action = null) {
  if (isFromKeyboard(event)) return false;
  const { detail, timeStamp, clientX, clientY } = event;
  const press = { action, isTouch, timeStamp, clientX, clientY };
  if (detail > 1) return true;
  if (last && isSamePlace(last, press) && timeStamp - last.timeStamp < shortestWait(press)) return true;
  last = press;
  return false;
}
