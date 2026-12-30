import { useEffect, useState } from "react";
import { Card } from "@/components/Card.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { ThenAndNow } from "@/components/ThenAndNow.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { goalOf, GOALS, markDone } from "@/library/play-out.js";
import { compareMaterial } from "@/game/material.js";
import { addressOf } from "@/hooks/useLocation.js";
import { usePlayOut } from "@/hooks/usePlayOut.js";
import { useText } from "@/hooks/useText.js";
import { nameMove } from "@/text/describe.js";
import "./PlayOut.css";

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
  countDone,
}) {
  const text = useText();
  const { t } = text;
  const [engine] = useState(() => createBrowserEngine());
  useEffect(() => () => engine.stop(), [engine]);
  const play = usePlayOut({ position, played, rating, engine, isPlaying, onStart });
  const isDone = GOOD_ENDS.includes(play.end);
  useEffect(() => {
    if (isDone) markDone(position.key);
  }, [isDone, position.key]);
  const { game } = position;
  const against = isPlaying
    ? { ...game, players: { you: { name: t("you") }, opponent: { name: t("computer"), rating } } }
    : game;
  const then = position.chances.slice(position.ply).filter((_, i) => i % 2 === 0);

  return (
    <GameFrame
      story={
        isPlaying ? (
          <>
            <h1 className="play-out__title">{t(`goal_${goalOf(position)}`)}</h1>
            <Card
              {...describePlay(text, position, play, {
                then,
                harder,
                canGoOn: Boolean(onNext),
                countDone,
                back,
              })}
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

function describePlay(text, position, play, { then, harder, canGoOn, countDone, back }) {
  const { t, tCount } = text;
  const { slip, end, hint, goal, moves, takenBack, ply, line, chance } = play;
  const link = { action: "back", label: back };
  if (slip) {
    return {
      heading: t("playSlipped", { move: nameMove(ply - 1, play.tried) }),
      swing: `${Math.round(slip.before)}% → ${Math.round(slip.after)}%`,
      sentences: [],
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
    const next = canGoOn && { action: "next", label: t("playNext"), isMain: isGood, isOnward: true };
    const stronger = harder && { action: "harder", label: t("harder", { rating: harder }), isMain: !canGoOn };
    return {
      heading: end === "drawn" ? t("playDrawn") : t(`${isGood ? "playEnd" : "playMiss"}_${goal}`),
      verdict: isGood ? "good" : null,
      sentences: [
        end === "resigned" && t("playResigned"),
        isCompared
          ? tCount("playCompared", moves, {
              chance: Math.round(line.at(-1)),
              then: Math.round(then[Math.min(moves, then.length - 1)]),
            })
          : tCount("playMoves", moves),
        takenBack > 0 && tCount("playTaken", takenBack),
        isGood && countDone > 0 && t("allDone", { count: countDone }),
      ].filter(Boolean),
      buttons: (isGood
        ? [next, stronger]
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
  const { moves: total, chance: target } = GOALS[goal];
  const number = Math.min(moves + 1, total);
  return {
    heading: total === Infinity ? t("playMove", { number }) : t("playMoveOf", { number, total }),
    sentences: [
      t("playNow", { chance: Math.round(chance) }),
      ["win", "hold"].includes(goal) ? t(`playGoal_${goal}`) : t("playGoal", { target }),
    ],
    buttons: moves > 0 ? [{ action: "takeBack", label: t("undo") }] : [],
    link,
  };
}
