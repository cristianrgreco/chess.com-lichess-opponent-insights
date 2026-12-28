import { test } from "SKILL/extension.mjs";

test("The main card", async ({ game, shoot }) => {
  await game.open("whereTurned");
  await game.finish();
  await shoot(game.card);
});
