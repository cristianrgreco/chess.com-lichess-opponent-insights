import { useMemo } from "react";
import "@/shared/panel.css";
import "./ChesscomApp.css";
import ClockColumns from "@/chesscom/components/presentational/ClockColumns.jsx";
import Endings from "@/chesscom/components/presentational/Endings.jsx";
import OpeningsList from "@/chesscom/components/presentational/OpeningsList.jsx";
import PanelHandle from "@/chesscom/components/presentational/PanelHandle.jsx";
import ResultsBoard from "@/chesscom/components/presentational/ResultsBoard.jsx";
import StandsOut from "@/chesscom/components/presentational/StandsOut.jsx";
import usePanelOpen from "@/chesscom/hooks/usePanelOpen.js";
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

export default function ChesscomApp({ gameInfo }) {
  const { userAnalytics, failed, retry } = useUserAnalyticsData({ platform: "chesscom", gameInfo });
  const summary = useMemo(() => userAnalytics && summarise(userAnalytics), [userAnalytics]);
  const { open, togglePanel } = usePanelOpen({ hasInsights: summary !== null });

  return (
    <aside className="ca_panel ca_chesscom" data-open={open} aria-label={t("panelLabel")} lang={locale}>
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
            <b>{t("loading")}</b>
            <span>{t("loadingTime")}</span>
          </p>
        )}
      </section>
      <Facts summary={summary} />
      {summary?.games > 0 && (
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
