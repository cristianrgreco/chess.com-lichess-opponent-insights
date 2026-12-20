import { useEffect, useMemo, useState } from "react";
import "@/shared/panel.css";
import "./ChesscomApp.css";
import ClockColumns from "@/chesscom/components/presentational/ClockColumns.jsx";
import Endings from "@/chesscom/components/presentational/Endings.jsx";
import InsightsOutline from "@/chesscom/components/presentational/InsightsOutline.jsx";
import OpeningsList from "@/chesscom/components/presentational/OpeningsList.jsx";
import PanelHandle from "@/chesscom/components/presentational/PanelHandle.jsx";
import ResultsBoard from "@/chesscom/components/presentational/ResultsBoard.jsx";
import StandsOut from "@/chesscom/components/presentational/StandsOut.jsx";
import {
  Facts,
  findInsights,
  LoadError,
  locale,
  Score,
  summarise,
  t,
  tCount,
  tSide,
  useUserAnalyticsData,
} from "@/shared";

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
      aria-label={t("panelLabel")}
      lang={locale}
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
        ) : summary === null ? (
          <InsightsOutline opponentColour={gameInfo.opponentColour} />
        ) : (
          <Insights
            summary={summary}
            opponentColour={gameInfo.opponentColour}
            replacesVisibleOutline={userChoice === true}
          />
        )}
      </div>
    </aside>
  );
}

function Insights({ summary, opponentColour, replacesVisibleOutline }) {
  const [settles] = useState(replacesVisibleOutline);
  const insights = useMemo(() => findInsights(summary), [summary]);

  return (
    <div className={`ca_chesscom__insights ${settles ? "ca_chesscom__insights--settling" : ""}`}>
      <section className="ca_chesscom__results">
        <ResultsBoard summary={summary} />
        <Score summary={summary} opponentColour={opponentColour} />
      </section>
      <Facts summary={summary} />
      {summary.games > 0 && (
        <>
          <StandsOut insights={insights} />
          <OpeningsList summary={summary} />
          <Endings summary={summary} />
          {summary.clock && <ClockColumns clock={summary.clock} />}
        </>
      )}
    </div>
  );
}

function describeGames(summary, { gameType, opponentColour }) {
  const kind = [t(gameType), tSide(opponentColour)];
  if (!summary) return t("recentGamesOfType", ...kind);
  if (summary.games === 0) return t("noGamesOfType", ...kind);
  if (summary.games === 1) return t("oneGameOfType", ...kind);
  return tCount("lastGamesOfType", summary.games, ...kind);
}
