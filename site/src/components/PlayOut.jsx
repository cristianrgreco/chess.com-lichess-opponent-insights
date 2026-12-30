import { useEffect, useState } from "react";
import { isMine } from "@insights/game.js";
import { moveNumber } from "@insights/board.js";
import { Card } from "@/components/Card.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { ThenAndNow } from "@/components/ThenAndNow.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { compareMaterial } from "@/game/material.js";
import { addressOf } from "@/hooks/useLocation.js";
import { goalOf, usePlayOut } from "@/hooks/usePlayOut.js";
import { useText } from "@/hooks/useText.js";
import { nameMove } from "@/text/describe.js";

const GOOD_ENDS = ["won", "resigned", "held"];

export function PlayOut({ position, played, isPlaying, before = null, back, onStart, onBack, onNext }) {
  const text = useText();
  const { t } = text;
  const [engine] = useState(() => createBrowserEngine());
  useEffect(() => () => engine.stop(), [engine]);
  const play = usePlayOut({ position, played, engine, onStart });
  const { game } = position;
  const against = isPlaying
    ? { ...game, players: { you: { name: t("you") }, opponent: { name: t("computer") } } }
    : game;
  const then = position.chances.slice(position.ply).filter((_, i) => i === 0 || isMine(game, position.ply + i - 1));

  return (
    <GameFrame
      story={
        isPlaying ? (
          <>
            <h1>{t(`goal_${goalOf(position)}`)}</h1>
            <Card
              {...describePlay(text, position, play, { canGoOn: Boolean(onNext), back })}
              actions={{ ...play, next: onNext, back: onBack }}
              onPress={() => {}}
            >
              {play.end && <ThenAndNow then={then} now={play.line} />}
            </Card>
            {play.end && (
              <p className="small">
                <Link href={addressOf(game)}>{t("playSeeGame")}</Link>
              </p>
            )}
          </>
        ) : (
          before
        )
      }
      board={
        <PlayedBoard
          {...play.board}
          game={against}
          chance={play.end === "resigned" || play.end === "won" ? 100 : play.end === "lost" ? 0 : play.chance}
          material={compareMaterial(play.fen, game.side)}
          label={t("board")}
        />
      }
    />
  );
}

function describePlay(text, position, play, { canGoOn, back }) {
  const { t } = text;
  const { slip, end, hint, moves, takenBack, ply } = play;
  const link = { action: "back", label: back };
  if (slip) {
    return {
      heading: t("playSlipped", { move: nameMove(ply - 1, play.tried) }),
      swing: `${Math.round(slip.before)}% → ${Math.round(slip.after)}%`,
      sentences: [t("playSlippedWhy")],
      buttons: [
        { action: "takeBack", label: t("takeBack"), isMain: true },
        { action: "showBetter", label: t("showBetter") },
        { action: "playOn", label: t("playAnyway") },
      ],
    };
  }
  if (end) {
    const isGood = GOOD_ENDS.includes(end);
    return {
      heading: t(`playEnd_${end === "resigned" ? "won" : end}`),
      verdict: isGood ? "good" : null,
      sentences: [
        end === "resigned" && t("playResigned"),
        text.tCount("playMoves", moves),
        takenBack > 0 ? text.tCount("playTaken", takenBack) : isGood && t("playClean"),
      ].filter(Boolean),
      buttons: [
        canGoOn && { action: "next", label: t("playNext"), isMain: true, isOnward: true },
        { action: "startAgain", label: t("startAgain") },
      ].filter(Boolean),
      link,
    };
  }
  if (hint) {
    return {
      heading: t("hintHeading", { move: nameMove(ply, hint.san) }),
      sentences: [t("hintWhy")],
      buttons: [],
      link,
    };
  }
  return {
    heading: t("playStart", { number: moveNumber(position.ply) }),
    sentences: [t(`playAs_${position.game.side}`)],
    buttons: moves > 0 ? [{ action: "takeBack", label: t("undo") }] : [],
    link,
  };
}
