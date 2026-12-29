import { test } from "SKILL/extension.mjs";

for (const [side, kind] of Object.entries({ White: "whatWon", Black: "whereTurned" })) {
  test(`The main card, with ${side}`, async ({ game, shoot }) => {
    await game.open(kind);
    await game.finish();
    await shoot(game.card);
  });
}
