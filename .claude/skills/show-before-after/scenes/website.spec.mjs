import { card, test } from "SKILL/website.mjs";

test("The main card", async ({ page, openGame, shoot }) => {
  await openGame("chesscom-031");
  await shoot(card(page));
});
