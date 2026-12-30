import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { Card } from "@/components/Card.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { isYourPiece, markMove, playableMoves } from "@/game/puzzle.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { navigate, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import { findParts, findPosition, isWinning, partAt, ratingsNow } from "@/library/parts.js";
import { describeOpponent } from "@/text/describe.js";

const THEIR_NODES = 4_000;
const THEIR_MOVE_MS = 500;

export function PlayPage() {
  const { t } = useText();
  usePageTitle(t("playOut"));
  const { query } = useLocation();
  const { games, storyOf } = useLibrary();
  const key = query.get("position");
  const position = findPosition(games, storyOf, key);
  if (!position) return <h1>{t("playOut")}</h1>;
  const [rated] = ratingsNow(games);
  const part = partAt(position.game, position.ply);
  const { positions = [] } = findParts(games, storyOf, rated.rating)?.parts.find((item) => item.part === part) ?? {};
  const place = positions.findIndex((other) => other.key === key);
  return <Play key={key} position={position} part={part} next={positions[place + 1] ?? positions[0]} />;
}

function endOf(fen, isYours) {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return isYours ? "playLost" : "playWon";
  return chess.isGameOver() ? "playDrawn" : null;
}

function Play({ position, part, next }) {
  const text = useText();
  const { t } = text;
  const { game, ply, before } = position;
  const start = { fen: game.positions[ply], last: null, chance: before, picked: null, moves: 0 };
  const [board, setBoard] = useState(start);
  const [engine] = useState(() => createBrowserEngine());
  useEffect(() => () => engine.stop(), [engine]);

  const { fen, last, chance, picked, moves } = board;
  const isYours = fen.split(" ")[1] === game.side[0];
  const end = endOf(fen, isYours);
  const isThinking = !isYours && !end;

  useEffect(() => {
    if (!isThinking) return undefined;
    let isWanted = true;
    const pause = new Promise((resolve) => setTimeout(resolve, THEIR_MOVE_MS));
    Promise.all([engine.evaluate(fen, THEIR_NODES), pause])
      .then(([evaluation]) => {
        if (!isWanted) return;
        const chess = new Chess(fen);
        const move = chess.move(toMove(evaluation.pv[0]));
        setBoard((current) => ({
          ...current,
          fen: chess.fen(),
          last: toUci(move),
          chance: 100 - winningChance(evaluation),
        }));
      })
      .catch((err) => isWanted && console.error("The computer couldn't move", err));
    return () => {
      isWanted = false;
    };
  }, [isThinking, fen, engine]);

  function pick(square) {
    const move = picked && playableMoves(fen, picked).find(({ to }) => to === square);
    if (move) setBoard({ ...board, fen: move.fen, last: move.uci, picked: null, moves: moves + 1 });
    else setBoard({ ...board, picked: isYourPiece(fen, square) && square !== picked ? square : null });
  }

  const shown = end === "playWon" ? 100 : end === "playLost" ? 0 : end === "playDrawn" ? 50 : chance;
  const heading = end ? t(end) : t(isWinning(position) ? "playWinning" : "playLevel");
  const sentences = end
    ? end === "playWon"
      ? [t("playWonWhy")]
      : []
    : moves === 0
      ? [t("playHow", { opponent: describeOpponent(text, game), chance: Math.round(before) })]
      : [t("playNow", { chance: Math.round(shown) })];

  return (
    <GameFrame
      story={
        <>
          <h1>{t("playOut")}</h1>
          <Card
            heading={heading}
            sentences={sentences}
            verdict={end === "playWon" ? "good" : null}
            buttons={[
              ...(end ? [{ action: "next", label: t("playNext"), isMain: true, isOnward: true }] : []),
              ...(moves > 0 ? [{ action: "again", label: t("playAgain") }] : []),
            ]}
            link={{ action: "back", label: t("playBack") }}
            actions={{
              next: () => navigate(`/play?${new URLSearchParams({ position: next.key })}`),
              again: () => setBoard(start),
              back: () => navigate(`/parts?part=${part}`),
            }}
            onPress={() => {}}
          />
        </>
      }
      board={
        <PlayedBoard
          game={game}
          chance={shown}
          fen={fen}
          marks={{ ...(last && markMove(last, "on")), ...(picked && { [picked]: "on" }) }}
          targets={picked ? playableMoves(fen, picked).map(({ to }) => to) : []}
          label={t("board")}
          onPick={isYours && !end ? pick : null}
          canDrag={(square) => isYours && !end && isYourPiece(fen, square)}
        />
      }
    />
  );
}
