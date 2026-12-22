import { useId, useMemo, useState } from "react";
import "@/shared/panel.css";
import "./LichessApp.css";
import SignIn from "@/lichess/components/presentational/SignIn.jsx";
import Tabs from "@/lichess/components/presentational/Tabs.jsx";
import TileBoard from "@/lichess/components/presentational/TileBoard.jsx";
import {
  ClockLabels,
  ClockNames,
  EndingLabels,
  EndingNames,
  OpeningLabels,
} from "@/lichess/components/presentational/ViewLabels.jsx";
import useLichessAuth, { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import usePostgameCard from "@/lichess/hooks/usePostgameCard.js";
import useWidth from "@/lichess/hooks/useWidth.js";
import {
  boardFrame,
  isSlim,
  layOutClock,
  layOutEndings,
  layOutOpenings,
  layOutPreview,
  layOutResults,
  outlineClock,
  outlineEndings,
  outlineOpenings,
  outlineResults,
  VIEW_HEIGHT,
} from "@/lichess/tile-layouts.js";
import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import useRatingRequest from "@/postgame/useRatingRequest.js";
import {
  Blank,
  Facts,
  findInsights,
  Insight,
  LoadError,
  locale,
  LookingUp,
  Score,
  ScoreOutline,
  summarise,
  t,
  tCount,
  usePreferences,
  useUserAnalyticsData,
} from "@/shared";

const TABS = [
  { key: "RESULTS", label: t("results"), insight: "results" },
  { key: "OPENINGS", label: t("openings"), insight: "openings" },
  { key: "ENDINGS", label: t("endings"), insight: "endings" },
  { key: "CLOCK", label: t("clock"), insight: "clock" },
];
const POSTGAME = { key: "POSTGAME", label: t("postgame") };
const ROOMY_WIDTH = 310;
const LAYOUTS = {
  RESULTS: layOutResults,
  OPENINGS: layOutOpenings,
  ENDINGS: layOutEndings,
  CLOCK: (summary, width) => (summary.clock ? layOutClock(summary, width) : { tiles: [] }),
};
const OUTLINES = {
  RESULTS: outlineResults,
  OPENINGS: outlineOpenings,
  ENDINGS: outlineEndings,
  CLOCK: outlineClock,
};
const SIGN_IN_HEIGHT = 284;
const SLIM_SIGN_IN_HEIGHT = 300;
const PREVIEW_TOP = 106;
const SIGNED_OUT = new Set([CONNECTION.connect, CONNECTION.waiting, CONNECTION.refused, CONNECTION.expired]);

export default function LichessApp({ port, gameInfo }) {
  const [selectedTab, setSelectedTab] = useState(null);
  const [leftPostgame, setLeftPostgame] = useState(false);
  const [viewRef, width] = useWidth();
  const panelId = useId();

  const { preferences, savePreferences } = usePreferences({ port });
  const { connection, accessToken, connect, expire } = useLichessAuth({ port, user: gameInfo.user });
  const { userAnalytics, failed, retry } = useUserAnalyticsData({
    platform: "lichess",
    gameInfo,
    accessToken,
    onUnauthorised: expire,
  });
  const summary = useMemo(() => userAnalytics && summarise(userAnalytics), [userAnalytics]);

  const signedOut = SIGNED_OUT.has(connection);
  const card = usePostgameCard({ opponentColour: gameInfo.opponentColour, isSignedOut: signedOut });
  const { asksForRating, closeRatingRequest } = useRatingRequest(card);
  const showsPostgame = card !== null && !leftPostgame;
  const isRoomy = width >= ROOMY_WIDTH;
  const tabs = card ? [...TABS, isRoomy ? POSTGAME : { ...POSTGAME, icon: <Flag /> }] : TABS;

  const savedTab = TABS.find(({ key }) => key === (selectedTab ?? preferences?.currentTab)) ?? TABS[0];
  const currentTab = showsPostgame ? POSTGAME.key : savedTab.key;
  const layout = useMemo(() => {
    if (signedOut) return layOutPreview(width, PREVIEW_TOP);
    if (!summary) return OUTLINES[savedTab.key](width);
    if (summary.games === 0 && savedTab.key !== "RESULTS") return { tiles: [] };
    return LAYOUTS[savedTab.key](summary, width);
  }, [signedOut, summary, savedTab, width]);

  const waiting = !signedOut && !summary && !failed;
  const signInHeight = isSlim(width) ? SLIM_SIGN_IN_HEIGHT : SIGN_IN_HEIGHT;

  function changeTab(tab) {
    setLeftPostgame(card !== null && tab !== POSTGAME.key);
    if (tab === POSTGAME.key) return;
    setSelectedTab(tab);
    console.log("Saving preferences");
    savePreferences({ currentTab: tab });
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
        aria-labelledby={signedOut || showsPostgame ? undefined : `${panelId}-${savedTab.key}`}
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
            {waiting && (
              <OutlineLabels
                tab={savedTab.key}
                layout={layout}
                width={width}
                opponentColour={gameInfo.opponentColour}
              />
            )}
            {!signedOut && summary && (
              <View
                tab={savedTab.key}
                summary={summary}
                layout={layout}
                width={width}
                opponentColour={gameInfo.opponentColour}
              />
            )}
          </>
        )}
      </div>
      {!signedOut && (
        <>
          <div className="ca_tab_insight">
            {waiting ? (
              <LookingUp />
            ) : (
              <TabInsight summary={summary} gameType={gameInfo.gameType} kind={savedTab.insight} />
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
            stacks={isRoomy ? "when-long" : "always"}
            onCloseRating={asksForRating ? closeRatingRequest : null}
          />
        </div>
      )}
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

function View({ tab, summary, layout, width, opponentColour }) {
  if (tab === "RESULTS") {
    return (
      <BesideBoard width={width}>
        <small>{summary.games === 0 ? t("noGames") : tCount("lastGames", summary.games)}</small>
        <Score summary={summary} opponentColour={opponentColour} />
      </BesideBoard>
    );
  }
  if (summary.games === 0 || (tab === "CLOCK" && !summary.clock)) {
    return <p className="ca_view__empty">{t("nothingToShow")}</p>;
  }
  if (tab === "OPENINGS") {
    return <OpeningLabels rows={layout.rows} width={width} />;
  }
  if (tab === "ENDINGS") {
    return <EndingLabels layout={layout} summary={summary} width={width} />;
  }
  return <ClockLabels layout={layout} start={summary.clock.start} width={width} />;
}

function OutlineLabels({ tab, layout, width, opponentColour }) {
  if (tab === "RESULTS") {
    return (
      <BesideBoard width={width}>
        <small>
          <Blank width={74} />
        </small>
        <ScoreOutline opponentColour={opponentColour} />
      </BesideBoard>
    );
  }
  if (tab === "ENDINGS") {
    return <EndingNames layout={layout} width={width} />;
  }
  return tab === "CLOCK" && <ClockNames width={width} />;
}

function BesideBoard({ width, children }) {
  const { textLeft } = boardFrame(width);
  return (
    <div className="ca_beside_board" style={{ left: textLeft, "--ca-text-left": `${textLeft}px` }}>
      {children}
    </div>
  );
}

function TabInsight({ summary, gameType, kind }) {
  const insight = useMemo(
    () => (summary?.games ? findInsights(summary, gameType)[kind] : null),
    [summary, gameType, kind],
  );
  return insight && <Insight insight={insight} />;
}
