import { writeFileSync } from "node:fs";
import path from "node:path";

const SMALLEST_TAP = 24;
const SHORTENED_ON_PURPOSE = ".ca_variations, .game-row__why";
const PRESSED_ELSEWHERE = ".board, p, li > span, .ca_chesscom__handle, .game-over-modal";

const MEASURING = {
  smallestTap: SMALLEST_TAP,
  shortenedOnPurpose: SHORTENED_ON_PURPOSE,
  pressedElsewhere: PRESSED_ELSEWHERE,
};

const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function measure(root, { smallestTap, shortenedOnPurpose, pressedElsewhere }) {
  const isShown = (element) =>
    element.getClientRects().length > 0 &&
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    !element.closest("svg, .visually-hidden, .ca_visually_hidden");
  const wordsOf = (element) =>
    (element.getAttribute("aria-label") ?? element.textContent).trim().replace(/\s+/g, " ").slice(0, 60);
  const nameOf = (element) => `${element.tagName.toLowerCase()}.${element.className} "${wordsOf(element)}"`;
  const clips = ({ overflowX, overflowY }) =>
    [overflowX, overflowY].some((value) => ["hidden", "clip"].includes(value));
  const grownBy = (element, sides) => {
    const area = getComputedStyle(element, "::before");
    if (area.position !== "absolute" || area.content === "none") return 0;
    return sides.reduce((sum, side) => sum + Math.max(0, -parseFloat(area[side]) || 0), 0);
  };
  const width = document.documentElement.clientWidth;
  const problems = [];

  if (document.documentElement.scrollWidth > width) problems.push("The page scrolls sideways");
  for (const element of [root, ...root.querySelectorAll("*")].filter(isShown)) {
    const style = getComputedStyle(element);
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = element;
    const hasWords = Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.data.trim());
    if (hasWords && clientWidth > 0 && scrollWidth > clientWidth + 1) problems.push(`Cut off: ${nameOf(element)}`);
    if (element.matches(shortenedOnPurpose)) continue;
    if (clips(style) && clientHeight > 0 && scrollHeight > clientHeight + 1 && wordsOf(element)) {
      problems.push(`Lines cut off: ${nameOf(element)}`);
    }
  }
  for (const element of root.querySelectorAll("a, button, select, input, textarea")) {
    if (!isShown(element) || element.closest(pressedElsewhere)) continue;
    const box = (element.closest("label") ?? element).getBoundingClientRect();
    const height = box.height + grownBy(element, ["top", "bottom"]);
    const tapWidth = box.width + grownBy(element, ["left", "right"]);
    if (height < smallestTap || tapWidth < smallestTap) problems.push(`Hard to press: ${nameOf(element)}`);
  }
  return [...new Set(problems)];
}

export const withCloseLook = (base) =>
  base.extend({
    look: [null, { option: true }],

    see: async ({ page, look }, use, { title }) => {
      const { place, theme, language, folder } = look;
      const mistakes = [];
      page.on("pageerror", (error) => mistakes.push(`Error: ${error.message}`));

      await use(async (part, { target = page, isWholePage = false } = {}) => {
        const name = part ? `${title}, ${part}` : title;
        await page.evaluate(() => document.fonts.ready);
        const file = `${[name, place, theme, language].map(slug).join("--")}.png`;
        const root = target === page ? page.locator("body") : target;
        const problems = [...mistakes, ...(await root.evaluate(measure, MEASURING))];
        await target.screenshot({
          path: path.join(folder, file),
          animations: "disabled",
          ...(target === page && { fullPage: isWholePage }),
        });
        const state = { name, look: [place, theme, language].join(", "), file, problems };
        writeFileSync(path.join(folder, `${file}.json`), JSON.stringify(state));
      });
    },
  });
