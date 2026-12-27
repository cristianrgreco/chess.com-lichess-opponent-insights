document.addEventListener("ca-read-board", () => {
  const game = document.querySelector("wc-chess-board")?.game;

  if (game?.getVariant() === "chess" && game.timeControl.get()) {
    document.documentElement.dataset.caGameType = game.timeControl.getType();
  }
});
