import { expect } from "@playwright/test";

export const SEES_FAINT_COLOURS = { threshold: 0.02 };

const OBSTACLES =
  ".ca_tile, .ca_track, .ca_blank, .ca_facts__blank, .ca_clock i, .ca_bar, .ca_results_board, .ca_tiles__board, .ca_sign_in__logo, .ca_position";
const NOT_SHOWN = ".ca_visually_hidden, .ca_tiles__board--hidden, .ca_chesscom__handle";
const ONE_LINE_OF_MANY = ".ca_variations";

export const chartColours = (panel) =>
  panel.evaluate((root) =>
    Array.from(
      root.querySelectorAll(".ca_square, .ca_bar *, .ca_clock i, .ca_tile, .ca_board *, .ca_streak"),
      (part) =>
        part.matches(".ca_streak")
          ? getComputedStyle(part, "::before").backgroundColor
          : getComputedStyle(part).backgroundColor,
    ),
  );

export function findMisplacedText(panel, { mayWrap = false, longOpeningName = "" } = {}) {
  return panel.evaluate(
    (root, options) => {
      const ROUNDING = 1;

      const isShown = (element) =>
        element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
        !element.closest(options.notShown) &&
        !isOnAHiddenLine(element);
      const isOnAHiddenLine = (element) => {
        const line = element.closest(options.oneLineOfMany);
        return line && element.getBoundingClientRect().top >= line.getBoundingClientRect().bottom;
      };
      const textNodesOf = (element) =>
        Array.from(element.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
      const overlap = (a, b) =>
        a.left < b.right - ROUNDING &&
        b.left < a.right - ROUNDING &&
        a.top < b.bottom - ROUNDING &&
        b.top < a.bottom - ROUNDING;

      const measure = (element) => {
        const rects = textNodesOf(element).flatMap((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return Array.from(range.getClientRects());
        });
        const { textOverflow, lineHeight } = getComputedStyle(element);
        const shortened = textOverflow === "ellipsis";
        const end = shortened ? element.getBoundingClientRect().right : Infinity;
        const outsideLine = Math.max(0, (rects[0].height - (parseFloat(lineHeight) || Infinity)) / 2);
        const boxes = rects.map(({ left, right, top, bottom }) => ({
          left,
          right: Math.min(right, end),
          top: top + outsideLine,
          bottom: bottom - outsideLine,
        }));
        return {
          element,
          text: element.textContent,
          mayBeShortened:
            shortened &&
            (element.textContent.includes(options.longOpeningName) || element.closest(options.oneLineOfMany)),
          lines: new Set(rects.map(({ bottom }) => Math.round(bottom))).size,
          boxes,
          left: Math.min(...boxes.map(({ left }) => left)),
          right: Math.max(...boxes.map(({ right }) => right)),
        };
      };

      const covers = (text, boxes) => text.boxes.some((line) => boxes.some((box) => overlap(line, box)));

      const texts = Array.from(root.querySelectorAll("*"))
        .filter((element) => textNodesOf(element).length > 0 && isShown(element))
        .map(measure);
      const obstacles = Array.from(root.querySelectorAll(options.obstacles))
        .filter(isShown)
        .map((element) => element.getBoundingClientRect())
        .filter(({ width }) => width > 0);
      const panelBox = root.getBoundingClientRect();

      return texts.flatMap((text, i) => {
        const { scrollWidth, clientWidth } = text.element;
        return [
          !options.mayWrap && text.lines > 1 && "wraps",
          !text.mayBeShortened && clientWidth > 0 && scrollWidth > clientWidth && "is cut off",
          (text.left < panelBox.left || text.right > panelBox.right) && "leaves the panel",
          texts.slice(i + 1).some((other) => covers(text, other.boxes)) && "overlaps other text",
          covers(text, obstacles) && "overlaps a picture",
        ]
          .filter(Boolean)
          .map((problem) => `"${text.text}" ${problem}`);
      });
    },
    { mayWrap, longOpeningName, obstacles: OBSTACLES, notShown: NOT_SHOWN, oneLineOfMany: ONE_LINE_OF_MANY },
  );
}

export async function lowestTextContrast(page, selector) {
  return Math.min(...(await contrasts(page, `${selector} *`, "color")));
}

export const backgroundContrasts = (page, selector) => contrasts(page, selector, "backgroundColor");

async function contrasts(page, selector, property) {
  const parts = await page.evaluate(
    ({ selector, property }) => {
      const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const toRgba = (colour) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data);
      };
      const isText = property === "color";
      const hasText = ({ childNodes }) =>
        Array.from(childNodes).some((node) => node.nodeType === 3 && node.data.trim());
      return Array.from(document.querySelectorAll(selector))
        .filter((element) => !isText || hasText(element))
        .map((element) => {
          let surface = isText ? element : element.parentElement;
          while (surface.parentElement && toRgba(getComputedStyle(surface).backgroundColor)[3] < 255) {
            surface = surface.parentElement;
          }
          return {
            colour: toRgba(getComputedStyle(element)[property]),
            surface: toRgba(getComputedStyle(surface).backgroundColor),
          };
        });
    },
    { selector, property },
  );
  return parts.map(({ colour, surface }) => contrast(colour, surface));
}

export function expectColumnsToStandOut(columns) {
  const [slowest, ...others] = columns.toSorted((a, b) => b - a);
  expect(slowest).toBeGreaterThan(10);
  expect(others.filter((column) => column >= 3).length).toBeGreaterThanOrEqual(columns.length / 2);
}

function contrast([r, g, b, alpha], surface) {
  const opacity = alpha / 255;
  const text = [r, g, b].map((channel, i) => channel * opacity + surface[i] * (1 - opacity));
  const [darker, lighter] = [luminance(text), luminance(surface)].sort((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(colour) {
  const [r, g, b] = colour.slice(0, 3).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export async function textPositions(panel) {
  const positions = await panel.evaluate((root) =>
    Array.from(root.querySelectorAll(":not([role='status'] *)"))
      .filter((element) => Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.data.trim()))
      .map((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const { x, y } = range.getBoundingClientRect();
        return [element.textContent, [x, y].map(Math.round)];
      }),
  );
  return Object.fromEntries(positions);
}

const WIDTH_OF_REAL_NUMBERS = 1;

export function expectNothingMoved(before, after) {
  expect(after).toMatchObject(Object.fromEntries(Object.keys(before).map((text) => [text, expect.any(Array)])));
  for (const [text, [x, y]] of Object.entries(before)) {
    const [newX, newY] = after[text];
    expect(Math.abs(newX - x), `"${text}" moved sideways`).toBeLessThanOrEqual(WIDTH_OF_REAL_NUMBERS);
    expect(newY, `"${text}" moved up or down`).toEqual(y);
  }
}

export async function pauseAnimations(page) {
  const style = await page.addStyleTag({ content: ".ca_panel * { animation-play-state: paused !important }" });
  return () => style.evaluate((element) => element.remove());
}

export const runningAnimations = (page, name) =>
  page.evaluate(
    (prefix) => document.getAnimations().filter(({ animationName }) => animationName?.startsWith(prefix)).length,
    name,
  );
