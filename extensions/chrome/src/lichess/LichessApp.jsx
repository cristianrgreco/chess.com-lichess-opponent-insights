import { useId, useMemo, useState } from "react";
import "@/shared/panel.css";
import "./LichessApp.css";
import SignIn from "@/lichess/components/presentational/SignIn.jsx";
import Tabs from "@/lichess/components/presentational/Tabs.jsx";
import TileBoard from "@/lichess/components/presentational/TileBoard.jsx";
import { ClockLabels, EndingLabels, OpeningLabels } from "@/lichess/components/presentational/ViewLabels.jsx";
import useLichessAuth, { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import useWidth from "@/lichess/hooks/useWidth.js";
import {
  boardFrame,
  isSlim,
  layOutClock,
  layOutEndings,
  layOutKnight,
  layOutOpenings,
  layOutPreview,
  layOutResults,
  VIEW_HEIGHT,
} from "@/lichess/tile-layouts.js";
import {
  Facts,
  findInsights,
  Insight,
  LoadError,
  locale,
  Score,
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
const LAYOUTS = {
  RESULTS: layOutResults,
  OPENINGS: layOutOpenings,
  ENDINGS: layOutEndings,
  CLOCK: (summary, width) => (summary.clock ? layOutClock(summary, width) : { tiles: [] }),
};
const SIGN_IN_HEIGHT = 284;
const SLIM_SIGN_IN_HEIGHT = 300;
const PREVIEW_TOP = 106;
const SIGNED_OUT = new Set([CONNECTION.connect, CONNECTION.waiting, CONNECTION.refused, CONNECTION.expired]);

export default function LichessApp({ port, gameInfo }) {
  const [selectedTab, setSelectedTab] = useState(null);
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

  const savedTab = TABS.find(({ key }) => key === (selectedTab ?? preferences?.currentTab)) ?? TABS[0];
  const signedOut = SIGNED_OUT.has(connection);
  const layout = useMemo(() => {
    if (signedOut) return layOutPreview(width, PREVIEW_TOP);
    if (!summary) return layOutKnight(width);
    if (summary.games === 0 && savedTab.key !== "RESULTS") return { tiles: [] };
    return LAYOUTS[savedTab.key](summary, width);
  }, [signedOut, summary, savedTab, width]);

  const signInHeight = isSlim(width) ? SLIM_SIGN_IN_HEIGHT : SIGN_IN_HEIGHT;

  function changeTab(currentTab) {
    setSelectedTab(currentTab);
    console.log("Saving preferences");
    savePreferences({ currentTab });
  }

  return (
    <section
      className={`ca_panel ca_lichess ${isSlim(width) ? "ca_lichess--slim" : ""}`}
      aria-label={t("panelLabel")}
      lang={locale}
    >
      {!signedOut && <Tabs tabs={TABS} currentTab={savedTab.key} onChange={changeTab} panelId={panelId} />}
      <div
        ref={viewRef}
        id={panelId}
        className="ca_view"
        role={signedOut ? undefined : "tabpanel"}
        aria-labelledby={signedOut ? undefined : `${panelId}-${savedTab.key}`}
        style={{ height: signedOut ? signInHeight : VIEW_HEIGHT }}
      >
        {failed ? (
          <LoadError site="Lichess" onRetry={retry} />
        ) : (
          <>
            {width > 0 && <TileBoard layout={layout} width={width} waiting={!signedOut && !summary} />}
            {signedOut && <SignIn connection={connection} onConnect={connect} preview={layout} />}
            {!signedOut && !summary && <Waiting width={width} />}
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
          <TabInsight summary={summary} kind={savedTab.insight} />
          <Facts summary={summary} />
        </>
      )}
    </section>
  );
}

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

function Waiting({ width }) {
  return (
    <BesideBoard width={width}>
      <p className="ca_waiting">
        <b>{t("loading")}</b>
        <span>{t("loadingTime")}</span>
      </p>
    </BesideBoard>
  );
}

function BesideBoard({ width, children }) {
  const { textLeft } = boardFrame(width);
  return (
    <div className="ca_beside_board" style={{ left: textLeft, "--ca-text-left": `${textLeft}px` }}>
      {children}
    </div>
  );
}

function TabInsight({ summary, kind }) {
  const insight = useMemo(() => (summary?.games ? findInsights(summary)[kind] : null), [summary, kind]);
  return <div className="ca_tab_insight">{insight && <Insight insight={insight} />}</div>;
}
