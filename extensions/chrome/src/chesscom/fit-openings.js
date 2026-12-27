const SHORT_WINDOW = { room: 80, name: 16, variations: 13, gap: 3 };
const TALL_WINDOW = { room: 152, name: 20, variations: 15, gap: 4 };

export function fitOpenings(openings, isTallWindow) {
  const heights = isTallWindow ? TALL_WINDOW : SHORT_WINDOW;
  const rows = [];
  let left = heights.room + heights.gap;
  for (const opening of openings) {
    left -= heights.gap + heights.name;
    if (left < 0) break;
    const showsVariations = opening.variations.length > 0 && left >= heights.variations;
    left -= showsVariations ? heights.variations : 0;
    rows.push({ ...opening, variations: showsVariations ? opening.variations : [] });
  }
  return { rows, isFull: rows.length < openings.length, ...heights };
}
