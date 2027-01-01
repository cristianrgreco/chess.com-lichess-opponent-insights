import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "../../../site/node_modules/@playwright/test/index.mjs";
import { readLevel } from "./find-four-players.mjs";

const COMPUTER = { viewport: { width: 1360, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const LATER_LOOKUP = /[?&](since|until)=/;

export async function openAsPlayer(folder, level, { isPhone = false, address = "/games" } = {}) {
  const { site, username, answers } = readLevel(folder, level);
  const context = await chromium.launchPersistentContext(path.join(folder, "profiles", level), {
    channel: "chromium",
    locale: "en-GB",
    colorScheme: "light",
    baseURL: readFileSync(path.join(folder, "address.txt"), "utf8"),
    ...(isPhone ? PHONE : COMPUTER),
  });
  const answerOf = (url) => {
    if (site === "lichess") return LATER_LOOKUP.test(url) ? "" : Object.values(answers)[0];
    return answers[Object.keys(answers).find((known) => known.toLowerCase() === url.toLowerCase())];
  };
  const answer = (route) => {
    const body = answerOf(route.request().url());
    return route.fulfill({
      status: body === undefined ? 404 : 200,
      body: body ?? "{}",
      headers: { "access-control-allow-origin": "*" },
    });
  };
  await context.route("https://api.chess.com/**", answer);
  await context.route("https://lichess.org/**", answer);
  await context.addInitScript(
    (players) => localStorage.setItem("players", players),
    JSON.stringify({ [site]: username }),
  );
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(address);
  return { page, close: () => context.close() };
}
