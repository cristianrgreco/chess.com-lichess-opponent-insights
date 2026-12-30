import { useEffect, useState } from "react";
import { isMine } from "@insights/game.js";

import { Card } from "@/components/Card.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { ThenAndNow } from "@/components/ThenAndNow.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { goalOf, LENGTH } from "@/library/play-out.js";
import { compareMaterial } from "@/game/material.js";
import { addressOf } from "@/hooks/useLocation.js";
import { usePlayOut } from "@/hooks/usePlayOut.js";
import { useText } from "@/hooks/useText.js";
import { nameMove } from "@/text/describe.js";

const GOOD_ENDS = ["mate", "resigned", "reached"];

export function PlayOut({
  position,
  played,
  rating,
  harder,
  isPlaying,
  before = null,
  back,
  onStart,
  onBack,
  onNext,
  onHarder,
}) {
  const text = useText();
  const { t } = text;
  const [engine] = useState(() => createBrowserEngine());
  useEffect(() => () => engine.stop(), [engine]);
  const play = usePlayOut({ position, played, rating, engine, onStart });
  const { game } = position;
  const against = isPlaying
    ? { ...game, players: { you: { name: t("you") }, opponent: { name: t("computer"), rating } } }
    : game;
  const then = position.chances.slice(position.ply).filter((_, i) => i === 0 || isMine(game, position.ply + i - 1));

  return (
    <GameFrame
      story={
        isPlaying ? (
          <>
            <h1>{t(`goal_${goalOf(position)}`)}</h1>
            <Card
              {...describePlay(text, position, play, { then, rating, harder, canGoOn: Boolean(onNext), back })}
              actions={{
                ...play,
                next: onNext,
                back: onBack,
                harder: () => {
                  onHarder();
                  play.startAgain();
                },
              }}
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
          chance={play.end === "mate" ? 100 : play.chance}
          material={compareMaterial(play.fen, game.side)}
          label={t("board")}
        />
      }
    />
  );
}

function describePlay(text, position, play, { then, rating, harder, canGoOn, back }) {
  const { t, tCount } = text;
  const { slip, end, hint, goal, moves, takenBack, ply, line } = play;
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
    const isCompared = !["mate", "resigned", "drawn"].includes(end);
    const chance = Math.round(line.at(-1));
    const gameHad = Math.round(then[Math.min(moves, then.length - 1)]);
    const next = canGoOn && { action: "next", label: t("playNext"), isMain: isGood, isOnward: true };
    return {
      heading: end === "drawn" ? t("playDrawn") : t(`${isGood ? "playEnd" : "playMiss"}_${goal}`),
      verdict: isGood ? "good" : null,
      sentences: [
        end === "resigned" && t("playResigned"),
        isCompared ? tCount("playCompared", moves, { chance, then: gameHad }) : tCount("playMoves", moves),
        takenBack > 0 && tCount("playTaken", takenBack),
      ].filter(Boolean),
      buttons: (isGood
        ? [next, harder && { action: "harder", label: t("harder", { rating: harder }) }]
        : [{ action: "startAgain", label: t("startAgain"), isMain: true }, next]
      ).filter(Boolean),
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
  const side = t(`playStart_${position.game.side}`);
  const isCounted = ["opening", "middlegame"].includes(goal);
  return {
    heading: isCounted ? t("playStart", { side, number: Math.min(moves + 1, LENGTH) }) : side,
    sentences: [goal !== "win" && t(`goalIs_${goal}`), t("playsLike", { rating })].filter(Boolean),
    buttons: moves > 0 ? [{ action: "takeBack", label: t("undo") }] : [],
    link,
  };
}
