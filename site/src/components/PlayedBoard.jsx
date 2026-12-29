import { Board } from "@/components/Board.jsx";
import { Position } from "@/components/GameFrame.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { useText } from "@/hooks/useText.js";

export function PlayedBoard({ game, chance, clocks = {}, material = {}, ...board }) {
  const { t } = useText();
  const { you, opponent } = game.players;
  const isKnown = game.moves.length > 0;
  return (
    <>
      <PlayerRow
        {...opponent}
        fallback={isKnown ? t("opponentFallback") : ""}
        clock={clocks.theirs}
        ahead={material.theirs}
      />
      <Position chance={chance} side={game.side}>
        <Board {...board} hasLabels site={game.site} isFlipped={game.side === "black"} />
      </Position>
      <PlayerRow {...you} fallback={isKnown ? t("youFallback") : ""} clock={clocks.yours} ahead={material.yours} />
    </>
  );
}
