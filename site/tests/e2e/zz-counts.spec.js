import { appendFileSync } from "node:fs";
import { addressOf, gameCalled, isExplained, test } from "./fixtures.js";
const say = (...words) => appendFileSync(process.env.OUT, words.join(" ") + "\n");
test("real", async ({ page }) => {
  test.setTimeout(200000);
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await page.goto(addressOf(gameCalled("chesscom-053")));
  await isExplained(page);
  await page.waitForTimeout(6000);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(2500);
    say((await page.locator(".card__text").innerText()).replaceAll("\n", " | ").slice(0, 200));
  }
  await page.waitForTimeout(15000);
  say(await page.evaluate(() => localStorage.getItem("usage")), problems.join("; ").slice(0, 400));
});
