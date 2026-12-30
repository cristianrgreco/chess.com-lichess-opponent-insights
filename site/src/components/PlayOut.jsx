import { useEffect, useState } from "react";
import { Card } from "@/components/Card.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { Link } from "@/components/Link.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { ThenAndNow } from "@/components/ThenAndNow.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { compareMaterial } from "@/game/material.js";
import { addressOf } from "@/hooks/useLocation.js";
import { usePlayOut } from "@/hooks/usePlayOut.js";
import { useShowBoard } from "@/hooks/useShowBoard.js";
import { useText } from "@/hooks/useText.js";
import { holdReading } from "@/library/background-reading.js";
import { savePlayedOut } from "@/storage/saved.js";
import { describePlay } from "@/text/describe-play.js";
import { nameMove } from "@/text/describe.js";
import { countUse } from "@/usage/usage.js";
import "./PlayOut.css";

export function PlayOut({
  position,
  rating,
  harder,
  canStart,
  isPlaying,
  before,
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
  const { boardArea, card, showBoard } = useShowBoard();
  const start = () => {
    countUse("startPlay");
    onStart();
  };
  const play = usePlayOut({ position, rating, engine, canStart, isPlaying, onStart: start });
  const { game } = position;
  const { end, isGood, answered, ply } = play;

  useEffect(() => (isPlaying ? holdReading() : undefined), [isPlaying]);
  useEffect(() => {
    if (isGood) savePlayedOut(position.key);
    if (end) countUse(isGood ? "reachGoal" : "missGoal");
  }, [end, isGood, position.key]);

  const shown = (action) => () => {
    showBoard();
    action();
  };
  const against = isPlaying
    ? { ...game, players: { you: { name: t("you") }, opponent: { name: t("computer"), rating } } }
    : game;
  const then = position.chances.slice(position.ply).filter((_, i) => i % 2 === 0);

  return (
    <GameFrame
      boardRef={boardArea}
      story={
        isPlaying ? (
          <>
            <h1 className="play-out__title">{t(`goal_${position.goal.name}`)}</h1>
            <div className="game__card" ref={card}>
              <Card
                {...describePlay(text, position, play, { then, harder, canGoOn: Boolean(onNext), countDone, back })}
                takesFocus
                actions={{
                  takeBack: shown(play.takeBack),
                  playOn: shown(play.playOn),
                  showBetter: shown(play.showBetter),
                  startAgain: shown(play.startAgain),
                  tryAgain: play.tryAgain,
                  next: onNext,
                  back: onBack,
                  harder: shown(() => {
                    onHarder();
                    play.startAgain();
                  }),
                }}
                onPress={() => {}}
              >
                {end && <ThenAndNow then={then} now={play.line} />}
              </Card>
            </div>
            <p className="visually-hidden" aria-live="polite">
              {answered && t("computerPlayed", { move: nameMove(ply - 1, answered) })}
            </p>
            {end && (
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
          chance={end === "mate" ? 100 : play.chance}
          material={compareMaterial(play.fen, game.side)}
          label={t("board")}
        />
      }
    />
  );
}
