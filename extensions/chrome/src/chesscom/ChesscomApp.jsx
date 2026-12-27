import { useEffect, useMemo, useRef, useState } from "react";
import "@/shared/panel.css";
import "./ChesscomApp.css";
import ClockColumns from "@/chesscom/components/ClockColumns.jsx";
import ClosedPanelCard from "@/chesscom/components/ClosedPanelCard.jsx";
import Endings from "@/chesscom/components/Endings.jsx";
import InsightsOutline from "@/chesscom/components/InsightsOutline.jsx";
import OpeningsList from "@/chesscom/components/OpeningsList.jsx";
import PanelHandle from "@/chesscom/components/PanelHandle.jsx";
import ResultsBoard from "@/chesscom/components/ResultsBoard.jsx";
import StandsOut from "@/chesscom/components/StandsOut.jsx";
import usePanelOpen from "@/chesscom/hooks/usePanelOpen.js";
import usePostgameCard from "@/chesscom/hooks/usePostgameCard.js";
import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import useRatingRequest from "@/postgame/hooks/useRatingRequest.js";
import Facts from "@/shared/components/Facts.jsx";
import LoadError from "@/shared/components/LoadError.jsx";
import Score from "@/shared/components/Score.jsx";
import useUserAnalyticsData from "@/shared/hooks/useUserAnalyticsData.js";
import { locale, t, tCount, tSide } from "@/shared/i18n.js";
import { findInsights } from "@/shared/insights.js";
import { summarise } from "@/shared/summary.js";

export default function ChesscomApp({ gameInfo }) {
  const { userAnalytics, failed, retry } = useUserAnalyticsData({ platform: "chesscom", gameInfo });
  const summary = useMemo(() => userAnalytics && summarise(userAnalytics), [userAnalytics]);
  const { open, openWhileLoading, staysClosed, togglePanel } = usePanelOpen({ hasInsights: summary !== null });
  const card = usePostgameCard();
  const { asksForRating, closeRatingRequest } = useRatingRequest(card);
  const [closedCard, setClosedCard] = useState(null);
  const content = useRef(null);
  const hasCard = card !== null;

  useEffect(() => {
    if (hasCard) content.current.scrollTop = 0;
  }, [hasCard]);

  const isBeside = hasCard && !card.isReading && !open && (staysClosed || failed);
  const beside = isBeside ? (closedCard === card ? "tab" : "card") : null;

  function toggle() {
    if (open) setClosedCard(card);
    togglePanel();
  }

  return (
    <aside
      className={`ca_panel ca_chesscom ${card ? "ca_chesscom--postgame" : ""}`}
      data-open={open}
      data-beside={beside}
      aria-label={t("panelLabel")}
      lang={locale}
    >
      {beside && (
        <ClosedPanelCard
          card={card}
          isOpen={beside === "card"}
          onOpen={() => setClosedCard(null)}
          onClose={() => setClosedCard(card)}
        />
      )}
      <PanelHandle open={open} opponent={gameInfo.opponent} summary={summary} failed={failed} onClick={toggle} />
      <div ref={content} className="ca_chesscom__content" inert={!open}>
        {card && (
          <section className="ca_chesscom__card ca_chesscom__postgame" aria-label={t("postgame")}>
            <PostgameCard card={card} site="chesscom" onCloseRating={asksForRating ? closeRatingRequest : null} />
          </section>
        )}
        <header>
          <h1 title={gameInfo.opponent}>{gameInfo.opponent}</h1>
          <p>{describeGames(summary, gameInfo)}</p>
        </header>
        {failed ? (
          <LoadError site="Chess.com" onRetry={retry} />
        ) : summary === null ? (
          <InsightsOutline opponentColour={gameInfo.opponentColour} />
        ) : (
          <Insights summary={summary} gameInfo={gameInfo} replacesVisibleOutline={openWhileLoading} />
        )}
      </div>
    </aside>
  );
}

function Insights({ summary, gameInfo: { opponentColour, gameType }, replacesVisibleOutline }) {
  const insights = useMemo(() => findInsights(summary, gameType), [summary, gameType]);

  return (
    <div className={`ca_chesscom__insights ${replacesVisibleOutline ? "ca_chesscom__insights--settling" : ""}`}>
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
