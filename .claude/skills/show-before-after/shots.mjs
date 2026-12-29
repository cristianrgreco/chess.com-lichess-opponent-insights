import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

const SURROUNDINGS = 10;
const MOST_OF_THE_WINDOW = 0.75;

const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function describeParts(root) {
  const PICTURES = ["svg", "img", "canvas", "video"];
  const LOOK = [
    "color",
    "backgroundColor",
    "backgroundImage",
    "border",
    "borderRadius",
    "boxShadow",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "letterSpacing",
    "opacity",
    "padding",
    "textDecorationLine",
  ];
  const origin = root.getBoundingClientRect();
  const wordsIn = (element) =>
    Array.from(element.childNodes)
      .filter(({ nodeType }) => nodeType === Node.TEXT_NODE)
      .map(({ textContent }) => textContent.trim())
      .filter(Boolean)
      .join(" ");
  const hasSurface = ({ backgroundColor, backgroundImage, borderStyle, boxShadow }) =>
    backgroundColor !== "rgba(0, 0, 0, 0)" ||
    backgroundImage !== "none" ||
    borderStyle !== "none" ||
    boxShadow !== "none";

  return [root, ...root.querySelectorAll("*")].flatMap((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const isInPicture = element.parentElement?.closest("svg");
    if (isInPicture || !width || !height) return [];
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return [];

    const tag = element.tagName.toLowerCase();
    const style = getComputedStyle(element);
    const isPicture = PICTURES.includes(tag);
    const words = isPicture ? "" : wordsIn(element);
    if (!words && !isPicture && !hasSurface(style)) return [];
    const drawing = !isPicture ? "" : element.currentSrc ? new URL(element.currentSrc).pathname : element.outerHTML;
    return {
      tag,
      words,
      style: [...LOOK.map((property) => style[property]), drawing].join("|"),
      size: words ? [Math.round(height)] : [Math.round(width), Math.round(height)],
      box: { x: x - origin.x, y: y - origin.y, width, height },
    };
  });
}

function drawPointer() {
  let pointer = null;
  const create = () => {
    pointer = document.createElement("div");
    pointer.innerHTML =
      '<svg width="20" height="24" viewBox="0 0 20 24"><path d="M2 1v18l4.6-4.3 3 7 3.2-1.4-3-6.8H16z" fill="#111" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    pointer.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;line-height:0";
    document.documentElement.append(pointer);
  };
  const follow = ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse") return;
    if (!pointer) create();
    pointer.style.translate = `${clientX - 2}px ${clientY - 1}px`;
  };
  addEventListener("pointermove", follow, true);
}

const isWholePage = (target) => typeof target.goto === "function";

function cropTo(screen, { x, y, width, height }) {
  const [left, top] = [Math.max(0, x), Math.max(0, y)];
  const [right, bottom] = [Math.min(screen.width, x + width), Math.min(screen.height, y + height)];
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function addSurroundings({ x, y, width, height }, windowWidth) {
  const fillsWindow = width > windowWidth * MOST_OF_THE_WINDOW;
  const left = fillsWindow ? 0 : Math.max(0, x - SURROUNDINGS);
  const right = fillsWindow ? windowWidth : Math.min(windowWidth, x + width + SURROUNDINGS);
  return { x: left, y: y - SURROUNDINGS, width: right - left, height: height + 2 * SURROUNDINGS };
}

async function frameInPage(page, target) {
  await target.evaluate((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    if (bottom <= 0 || top >= innerHeight) element.scrollIntoView({ block: "nearest" });
  });
  const box = await target.boundingBox();
  const { size, scrolled } = await page.evaluate(() => {
    const { clientWidth, scrollHeight } = document.documentElement;
    return { size: { width: clientWidth, height: scrollHeight }, scrolled: { x: scrollX, y: scrollY } };
  });
  const { x, y, ...rest } = addSurroundings(box, size.width);
  const frame = cropTo(size, { x: x + scrolled.x, y: y + scrolled.y, ...rest });
  return { frame, offset: { x: box.x + scrolled.x - frame.x, y: box.y + scrolled.y - frame.y } };
}

async function measure(target, offset) {
  const parts = await target.evaluate(describeParts);
  return parts.map(({ style, box, ...part }) => ({
    ...part,
    box: { ...box, x: box.x + offset.x, y: box.y + offset.y },
    style: createHash("sha1").update(style).digest("hex"),
  }));
}

export const withShots = (base) =>
  base.extend({
    look: [null, { option: true }],

    nameShot: async ({ look }, use, { title }) => {
      const { side, place, theme, language, folder } = look;
      await use((name = title, extension) => {
        const file = `${[slug(name), place, theme, language, side].join("-")}.${extension}`;
        const shot = { name, side, place, theme, language, file };
        return {
          file: path.join(folder, file),
          save: (data) => writeFileSync(path.join(folder, `${file}.json`), JSON.stringify({ ...shot, ...data })),
        };
      });
    },

    page: async ({ page, look }, use) => {
      if (look.place !== "phone") await page.addInitScript(drawPointer);
      await use(page);
    },

    shoot: async ({ page, nameShot }, use) => {
      await use(async (target, name) => {
        await page.evaluate(() => document.fonts.ready);
        const { file, save } = nameShot(name, "png");
        const picture = { path: file, animations: "disabled" };
        if (isWholePage(target)) {
          const offset = await page.evaluate(() => ({ x: -scrollX, y: -scrollY }));
          save({ ...page.viewportSize(), parts: await measure(page.locator("html"), offset) });
          return page.screenshot(picture);
        }
        const { frame, offset } = await frameInPage(page, target);
        save({ width: frame.width, height: frame.height, parts: await measure(target, offset) });
        await page.screenshot({ ...picture, fullPage: true, clip: frame });
      });
    },

    record: async ({ page, nameShot }, use) => {
      await use(async (action, target, name) => {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const screen = page.viewportSize();
        const { file, save } = nameShot(name, "webm");
        await page.screencast.start({ path: file, size: screen, quality: 100 });
        await action();
        const seen = isWholePage(target)
          ? { x: 0, y: 0, ...screen }
          : cropTo(screen, addSurroundings(await target.boundingBox(), screen.width));
        await page.screencast.stop();
        save({ ...seen, screen, parts: [] });
      });
    },
  });
