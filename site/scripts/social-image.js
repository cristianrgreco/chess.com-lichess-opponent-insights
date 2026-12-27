import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const site = path.resolve(import.meta.dirname, "..");
const read = (...parts) => readFileSync(path.join(site, ...parts));
const [example] = JSON.parse(read("src", "pages", "examples.json"));
const FONT = path.join("node_modules", "@fontsource-variable", "archivo", "files", "archivo-latin-wght-normal.woff2");
const ORIGIN = "http://social.test";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.route(`${ORIGIN}/**`, (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === "/") return route.fulfill({ contentType: "text/html", body: read("scripts", "social-image.html") });
  if (pathname === "/font.woff2") return route.fulfill({ contentType: "font/woff2", body: read(FONT) });
  if (pathname.startsWith("/pieces/"))
    return route.fulfill({ contentType: "image/svg+xml", body: read("src", "board", pathname) });
  return route.fulfill({ contentType: "image/png", body: read("public", pathname) });
});
await page.goto(ORIGIN);
await page.evaluate(async ({ fen, headline, before, after }) => {
  const font = new FontFace("Archivo Variable", "url(/font.woff2)", { weight: "100 900" });
  document.fonts.add(await font.load());
  const example = document.querySelector("#example");
  example.append(
    `${headline.en}: `,
    Object.assign(document.createElement("b"), { textContent: `${before}% to ${after}%` }),
  );
  const board = document.querySelector("svg");
  const add = (name, attributes) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries({ width: 1, height: 1, ...attributes }).forEach((attribute) => element.setAttribute(...attribute));
    board.append(element);
    return element;
  };
  for (let i = 0; i < 64; i++) {
    const [x, y] = [i % 8, Math.floor(i / 8)];
    add("rect", { x, y, fill: (x + y) % 2 ? "#739552" : "#ebecd0" });
  }
  const pictures = fen
    .split(" ")[0]
    .split("/")
    .flatMap((rank, y) =>
      Array.from(
        rank.replace(/\d/g, (count) => " ".repeat(count)),
        (letter, x) => ({ letter, x, y }),
      ),
    )
    .filter(({ letter }) => letter !== " ")
    .map(({ letter, x, y }) => {
      const href = `/pieces/${letter === letter.toUpperCase() ? "w" : "b"}${letter.toUpperCase()}.svg`;
      const picture = add("image", { x, y, href });
      return new Promise((resolve) => picture.addEventListener("load", resolve, { once: true }));
    });
  await Promise.all(pictures);
}, example);
await page.screenshot({ path: path.join(site, "public", "social.png") });
await browser.close();
