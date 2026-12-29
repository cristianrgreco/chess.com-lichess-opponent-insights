import { card, test } from "SKILL/website.mjs";

for (const [side, id] of Object.entries({ White: "chesscom-031", Black: "chesscom-033" })) {
  test(`The main card, with ${side}`, async ({ page, openGame, shoot }) => {
    await openGame(id);
    await shoot(card(page));
  });
}
