import { useEffect, useMemo, useState } from "react";
import "@/shared/panel.css";
import "./ChesscomApp.css";
import ClockGrid from "@/chesscom/components/presentational/ClockGrid.jsx";
import Endings from "@/chesscom/components/presentational/Endings.jsx";
import OpeningsList from "@/chesscom/components/presentational/OpeningsList.jsx";
import PanelHandle from "@/chesscom/components/presentational/PanelHandle.jsx";
import ResultsBoard from "@/chesscom/components/presentational/ResultsBoard.jsx";
import StandsOut from "@/chesscom/components/presentational/StandsOut.jsx";
import { Facts, findInsights, LoadError, plural, Score, summarise, useUserAnalyticsData } from "@/shared";

const AUTO_HIDE_DELAY_MS = 10_000;

export default function ChesscomApp({ gameInfo, keepOpen = false, onToggle }) {
  const [userChoice, setUserChoice] = useState(keepOpen ? true : null);
  const [autoHidden, setAutoHidden] = useState(false);
  const [hovered, setHovered] = useState(false);

  const { userAnalytics, failed, retry } = useUserAnalyticsData({ platform: "chesscom", gameInfo });
  const summary = useMemo(() => userAnalytics && summarise(userAnalytics), [userAnalytics]);

  const open = userChoice ?? (summary !== null && !autoHidden);
  const hidesItself = userChoice === null && summary !== null && !autoHidden && !hovered;

  useEffect(() => {
    if (!hidesItself) return;
    const timeout = setTimeout(() => setAutoHidden(true), AUTO_HIDE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [hidesItself]);

  function togglePanel() {
    setUserChoice(!open);
    onToggle?.(!open);
  }

  return (
    <aside
      className="ca_panel ca_chesscom"
      data-open={open}
      aria-label="Opponent insights"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <PanelHandle open={open} opponent={gameInfo.opponent} summary={summary} failed={failed} onClick={togglePanel} />
      <div className="ca_chesscom__content" inert={!open}>
        <header>
          <h1 title={gameInfo.opponent}>{gameInfo.opponent}</h1>
          <p>{describeGames(summary, gameInfo)}</p>
        </header>
        {failed ? (
          <LoadError site="Chess.com" onRetry={retry} />
        ) : (
          <Insights summary={summary} opponentColour={gameInfo.opponentColour} />
        )}
      </div>
    </aside>
  );
}

function Insights({ summary, opponentColour }) {
  const insights = useMemo(() => summary && findInsights(summary), [summary]);

  return (
    <div className={`ca_chesscom__insights ${summary ? "" : "ca_chesscom__insights--loading"}`}>
      <section className="ca_chesscom__results">
        <ResultsBoard summary={summary} />
        {summary ? (
          <Score summary={summary} opponentColour={opponentColour} />
        ) : (
          <p className="ca_chesscom__waiting">
            <b>Looking up their games</b>
            <span>This can take a few seconds.</span>
          </p>
        )}
      </section>
      <Facts summary={summary} />
      {summary?.games > 0 && (
        <>
          <StandsOut insights={insights} />
          <OpeningsList summary={summary} />
          <Endings summary={summary} />
          {summary.clock && <ClockGrid clock={summary.clock} />}
        </>
      )}
    </div>
  );
}

function describeGames(summary, { gameType, opponentColour }) {
  const colour = opponentColour === "white" ? "White" : "Black";
  if (!summary) return `Recent ${gameType} games as ${colour}`;
  if (summary.games === 0) return `No recent ${gameType} games as ${colour}`;
  if (summary.games === 1) return `Only 1 recent ${gameType} game as ${colour}`;
  return `Last ${plural(summary.games, `${gameType} game`)} as ${colour}`;
}
