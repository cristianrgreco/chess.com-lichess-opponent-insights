import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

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

const isWholePage = (target) => typeof target.goto === "function";

function cropTo(screen, { x, y, width, height }) {
  const [left, top] = [Math.max(0, x), Math.max(0, y)];
  const [right, bottom] = [Math.min(screen.width, x + width), Math.min(screen.height, y + height)];
  return { x: left, y: top, width: right - left, height: bottom - top };
}

async function measure(target) {
  const root = isWholePage(target) ? target.locator("html") : target;
  const parts = await root.evaluate(describeParts);
  return parts.map(({ style, ...part }) => ({ ...part, style: createHash("sha1").update(style).digest("hex") }));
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

    shoot: async ({ page, nameShot }, use) => {
      await use(async (target, name) => {
        await page.evaluate(() => document.fonts.ready);
        const { width, height } = isWholePage(target) ? target.viewportSize() : await target.boundingBox();
        const { file, save } = nameShot(name, "png");
        save({ width, height, parts: await measure(target) });
        await target.screenshot({ path: file, animations: "disabled" });
      });
    },

    record: async ({ page, nameShot }, use) => {
      await use(async (action, target, name) => {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const screen = page.viewportSize();
        const { file, save } = nameShot(name, "webm");
        await page.screencast.start({ path: file, size: screen, quality: 100 });
        await action();
        const seen = isWholePage(target) ? { x: 0, y: 0, ...screen } : cropTo(screen, await target.boundingBox());
        await page.screencast.stop();
        save({ ...seen, screen, parts: [] });
      });
    },
  });
