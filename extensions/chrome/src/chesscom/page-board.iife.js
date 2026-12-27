const FINISHED = /^(?:1-0|0-1|1\/2-1\/2)$/;

function describe(game) {
  const timeControl = game.timeControl.get();
  const isStandard = game.getVariant() === "chess";
  const result = game.getResult();
  return {
    gameType: isStandard && timeControl ? game.timeControl.getType() : null,
    finished: FINISHED.test(result)
      ? { result, timeControl, line: game.getLine(0).map(({ san, time }) => ({ san, time })) }
      : null,
  };
}

document.addEventListener("ca-read-board", () => {
  const game = document.querySelector("wc-chess-board")?.game;

  if (game) document.documentElement.dataset.caBoard = JSON.stringify(describe(game));
});
