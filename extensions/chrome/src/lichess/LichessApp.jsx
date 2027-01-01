import { useId, useMemo, useState } from "react";
import "@/shared/panel.css";
import "./LichessApp.css";
import { fitCard } from "@/lichess/card-fit.js";
import SignIn from "@/lichess/components/SignIn.jsx";
import Tabs from "@/lichess/components/Tabs.jsx";
import TileBoard from "@/lichess/components/TileBoard.jsx";
import useLichessAuth, { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import usePostgameCard from "@/lichess/hooks/usePostgameCard.js";
import useSavedTab from "@/lichess/hooks/useSavedTab.js";
import useWidth from "@/lichess/hooks/useWidth.js";
import { layOutPreview } from "@/lichess/preview-layout.js";
import { isSlim, VIEW_HEIGHT } from "@/lichess/tiles.js";
import { VIEWS } from "@/lichess/views/index.js";
import CardAnnouncement from "@/postgame/components/CardAnnouncement.jsx";
import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import useRatingRequest from "@/postgame/hooks/useRatingRequest.js";
import Facts from "@/shared/components/Facts.jsx";
import Insight from "@/shared/components/Insight.jsx";
import LoadError from "@/shared/components/LoadError.jsx";
import LookingUp from "@/shared/components/LookingUp.jsx";
import useUserAnalyticsData from "@/shared/hooks/useUserAnalyticsData.js";
import { locale, t } from "@/shared/i18n.js";
import { findInsights } from "@/shared/insights.js";
import { summarise } from "@/shared/summary.js";

const POSTGAME = { key: "POSTGAME", label: t("postgame") };
const ROOM_FOR_FIVE_NAMES = 250;
const SIGN_IN_HEIGHT = 284;
const SLIM_SIGN_IN_HEIGHT = 300;
const PREVIEW_TOP = 106;
const SIGNED_OUT = new Set([CONNECTION.connect, CONNECTION.waiting, CONNECTION.refused, CONNECTION.expired]);

export default function LichessApp({ gameInfo, savedConnection, savedTab, firstCard = null }) {
  const [chosenTab, chooseTab] = useSavedTab(savedTab);
  const [leftPostgame, setLeftPostgame] = useState(false);
  const [viewRef, width] = useWidth();
  const panelId = useId();

  const { connection, accessToken, connect, expire } = useLichessAuth({ user: gameInfo.user, savedConnection });
  const { userAnalytics, failed, retry } = useUserAnalyticsData({
    platform: "lichess",
    gameInfo,
    accessToken,
    onUnauthorised: expire,
  });
  const summary = useMemo(() => userAnalytics && summarise(userAnalytics), [userAnalytics]);

  const signedOut = SIGNED_OUT.has(connection);
  const card = usePostgameCard({ opponentColour: gameInfo.opponentColour, isSignedOut: signedOut, firstCard });
  const { asksForRating, closeRatingRequest } = useRatingRequest(card);
  const showsPostgame = card !== null && !leftPostgame;
  const postgameTab = width < ROOM_FOR_FIVE_NAMES ? { ...POSTGAME, icon: <Flag /> } : POSTGAME;
  const tabs = card ? [...VIEWS, postgameTab] : VIEWS;

  const view = VIEWS.find(({ key }) => key === chosenTab) ?? VIEWS[0];
  const currentTab = showsPostgame ? POSTGAME.key : view.key;
  const hasLoaded = !signedOut && summary !== null;
  const isEmpty = hasLoaded && !view.hasSomethingToShow(summary);
  const layout = useMemo(() => {
    if (signedOut) return layOutPreview(width, PREVIEW_TOP);
    if (!summary) return view.outline(width);
    return isEmpty ? { tiles: [] } : view.layOut(summary, width);
  }, [signedOut, summary, isEmpty, view, width]);

  const labels = { layout, width, opponentColour: gameInfo.opponentColour };
  const waiting = !signedOut && !summary && !failed;
  const signInHeight = isSlim(width) ? SLIM_SIGN_IN_HEIGHT : SIGN_IN_HEIGHT;

  function changeTab(tab) {
    setLeftPostgame(card !== null && tab !== POSTGAME.key);
    if (tab !== POSTGAME.key) chooseTab(tab);
  }

  return (
    <section
      className={classOf({ slim: isSlim(width), postgame: showsPostgame })}
      aria-label={t("panelLabel")}
      lang={locale}
    >
      {!signedOut && <Tabs tabs={tabs} currentTab={currentTab} onChange={changeTab} panelId={panelId} />}
      <div
        ref={viewRef}
        id={showsPostgame ? undefined : panelId}
        className="ca_view"
        role={signedOut || showsPostgame ? undefined : "tabpanel"}
        aria-labelledby={signedOut || showsPostgame ? undefined : `${panelId}-${view.key}`}
        style={{ height: signedOut ? signInHeight : VIEW_HEIGHT }}
      >
        {failed ? (
          <LoadError site="Lichess" onRetry={retry} />
        ) : (
          <>
            {width > 0 && (
              <TileBoard key={summary ? "games" : "outline"} layout={layout} width={width} waiting={waiting} />
            )}
            {signedOut && <SignIn connection={connection} onConnect={connect} preview={layout} />}
            {waiting && <view.OutlineLabels {...labels} />}
            {hasLoaded && !isEmpty && <view.Labels summary={summary} {...labels} />}
            {isEmpty && <p className="ca_view__empty">{t(summary?.games > 0 ? "noClockTimes" : "nothingToShow")}</p>}
          </>
        )}
      </div>
      {!signedOut && (
        <>
          <div className="ca_tab_insight">
            {waiting ? (
              <LookingUp />
            ) : (
              <TabInsight summary={summary} gameType={gameInfo.gameType} kind={view.insight} />
            )}
          </div>
          <Facts summary={summary} waiting={waiting} />
        </>
      )}
      {showsPostgame && (
        <div
          id={panelId}
          className="ca_lichess__postgame"
          role="tabpanel"
          aria-labelledby={`${panelId}-${POSTGAME.key}`}
        >
          <PostgameCard
            card={card}
            site="lichess"
            {...fitCard(width)}
            onCloseRating={asksForRating ? closeRatingRequest : null}
          />
        </div>
      )}
      <CardAnnouncement card={card} />
    </section>
  );
}

const classOf = ({ slim, postgame }) =>
  ["ca_panel ca_lichess", slim && "ca_lichess--slim", postgame && "ca_lichess--postgame"].filter(Boolean).join(" ");

const Flag = () => (
  <svg className="ca_tabs__icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path
      d="M3 1.5v13M3 2.5h9.5L10 6l2.5 3.5H3"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

function TabInsight({ summary, gameType, kind }) {
  const insight = useMemo(
    () => (summary?.games ? findInsights(summary, gameType)[kind] : null),
    [summary, gameType, kind],
  );
  return insight && <Insight insight={insight} />;
}
