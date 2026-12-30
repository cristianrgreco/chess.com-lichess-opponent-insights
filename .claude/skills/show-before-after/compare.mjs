const PIXELS_FORGIVEN = 1;

export function findDifferences(before, after) {
  const pairs = pairUp(before, after);
  const changes = [
    ...pairs.filter(([a, b]) => a.style !== b.style || isResized(a, b)),
    ...before.filter((part) => !pairs.some(([a]) => a === part)).map((part) => [part, null]),
    ...after.filter((part) => !pairs.some(([, b]) => b === part)).map((part) => [null, part]),
  ];
  const causes =
    changes.length > 0 ? changes.filter((change) => !isOnlyStretched(change, changes)) : pairs.filter(isMoved);
  return {
    before: causes.flatMap(([part]) => (part ? [part.box] : [])),
    after: causes.flatMap(([, part]) => (part ? [part.box] : [])),
    summary: causes.map(describe),
  };
}

export function keepVisible(boxes, { width, height }) {
  const isSeen = (box) => box.x < width && box.y < height && box.x + box.width > 0 && box.y + box.height > 0;
  return Array.from(new Map(boxes.filter(isSeen).map((box) => [Object.values(box).join(), box])).values());
}

function pairUp(before, after) {
  const lengths = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      lengths[i][j] = isSame(before[i], after[j])
        ? lengths[i + 1][j + 1] + 1
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const pairs = [];
  for (let i = 0, j = 0; i < before.length && j < after.length;) {
    if (isSame(before[i], after[j])) pairs.push([before[i++], after[j++]]);
    else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

const isSame = (a, b) => a.tag === b.tag && a.words === b.words;
const isResized = (a, b) => a.size.some((length, i) => Math.abs(length - b.size[i]) > PIXELS_FORGIVEN);

const isMoved = ([a, b]) =>
  Math.abs(a.box.x - b.box.x) > PIXELS_FORGIVEN || Math.abs(a.box.y - b.box.y) > PIXELS_FORGIVEN;

const isInside = (inner, outer) =>
  inner !== outer &&
  inner.x >= outer.x - PIXELS_FORGIVEN &&
  inner.y >= outer.y - PIXELS_FORGIVEN &&
  inner.x + inner.width <= outer.x + outer.width + PIXELS_FORGIVEN &&
  inner.y + inner.height <= outer.y + outer.height + PIXELS_FORGIVEN;

function isOnlyStretched([a, b], changes) {
  if (!a || !b || a.style !== b.style || a.words) return false;
  return changes.some(([c, d]) => (c && isInside(c.box, a.box)) || (d && isInside(d.box, b.box)));
}

function describe([before, after]) {
  const { tag, words } = before ?? after;
  const name = words ? `"${words}"` : `<${tag}>`;
  if (!after) return `${name} is gone`;
  if (!before) return `${name} is new`;
  if (before.style !== after.style) return `${name} looks different`;
  if (!isResized(before, after)) {
    const [across, down] = ["x", "y"].map((side) => Math.round(after.box[side] - before.box[side]));
    return `${name} moved ${across}px across and ${down}px down`;
  }
  return `${name} is ${before.size.join("x")} before and ${after.size.join("x")} after`;
}
