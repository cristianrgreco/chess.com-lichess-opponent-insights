import { useEffect, useState } from "react";
import "chart.js/auto";
import "./LichessApp.css";
import Tab from "@/lichess/components/presentational/Tab";
import TabContent from "@/lichess/components/presentational/TabContent.jsx";
import AuthWrapper from "@/lichess/components/presentational/AuthWrapper.jsx";
import useLichessAuth from "@/lichess/hooks/useLichessAuth.js";
import {
  PageStylesWrapper,
  DisconnectIcon,
  Disconnects,
  EloRange,
  ErrorBar,
  LICHESS_GAME_TYPES,
  MoveTimesChart,
  NotesIcon,
  OpeningsChart,
  OpponentNotesContainer,
  PuzzleIcon,
  PuzzleRating,
  StatsChart,
  Streak,
  usePreferences,
  useUserAnalyticsData,
} from "@/shared";

export default function LichessApp({ port, gameInfo }) {
  const [currentTab, setCurrentTab] = useState("STATS");
  const [opponentNotes, setOpponentNotes] = useState(null);
  const [error, setError] = useState(null);

  const { preferences, savePreferences } = usePreferences({ port });
  const { accessToken, startAuthFlow, clearAccessToken } = useLichessAuth({ port, user: gameInfo.user, setError });
  const userAnalytics = useUserAnalyticsData({
    platform: "lichess",
    gameInfo,
    accessToken,
    setError,
    onUnauthorised: clearAccessToken, // e.g. the token was revoked: ask the user to authorise again
  });

  useEffect(() => {
    if (preferences) {
      console.log(`Setting current tab from preferences: ${preferences.currentTab}`);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved tab arrives later from the background script, then the user can change it
      setCurrentTab(preferences.currentTab);
    } else {
      console.log("Preferences not found");
    }
  }, [preferences]);

  function onClickAuthorise() {
    setError(null);
    startAuthFlow();
  }

  function setAndSaveCurrentTab(currentTab) {
    setCurrentTab(currentTab);
    console.log("Saving preferences");
    savePreferences({ currentTab });
  }

  if (!LICHESS_GAME_TYPES.has(gameInfo.gameType)) {
    console.log(`Skipping unsupported game type ${gameInfo.gameType}`);
    return null;
  }

  return (
    <PageStylesWrapper>
      <div className="ca_container_root">
        {error ? <ErrorBar error={error} /> : null}
        <AuthWrapper accessToken={accessToken} onClickAuthorise={onClickAuthorise}>
          <div className="ca_container">
            <div className="ca_section ca_opponent_info">
              <EloRange isLoading={!userAnalytics} userAnalytics={userAnalytics} />
              <div className="ca_opponent_info_sections">
                <div className="ca_opponent_info_section" title="Puzzle Rating">
                  <PuzzleIcon width="16" height="16" />
                  <PuzzleRating userAnalytics={userAnalytics} />
                </div>
                <div className="ca_opponent_info_section" title="Disconnects">
                  <DisconnectIcon width="16" height="16" />
                  <Disconnects userAnalytics={userAnalytics} />
                </div>
                <div className="ca_opponent_info_section" title="Streak">
                  <span data-icon=""></span>
                  <Streak userAnalytics={userAnalytics} />
                </div>
              </div>
            </div>
            <div className="ca_section ca_tabs">
              <Tab label="STATS" currentTab={currentTab} setCurrentTab={setAndSaveCurrentTab}>
                Stats
              </Tab>
              <Tab label="OPENINGS" currentTab={currentTab} setCurrentTab={setAndSaveCurrentTab}>
                Openings
              </Tab>
              <Tab
                label="NOTES"
                currentTab={currentTab}
                setCurrentTab={setAndSaveCurrentTab}
                additionalClasses={`ca_tab_icon ${opponentNotes ? "ca_green_colour" : ""}`}
              >
                <NotesIcon width="16" height="16" />
              </Tab>
            </div>
            <TabContent label="STATS" currentTab={currentTab}>
              <StatsChart isLoading={!userAnalytics} userAnalytics={userAnalytics} />
              <MoveTimesChart isLoading={!userAnalytics} userAnalytics={userAnalytics} />
            </TabContent>
            <TabContent label="OPENINGS" currentTab={currentTab}>
              <OpeningsChart isLoading={!userAnalytics} userAnalytics={userAnalytics} />
            </TabContent>
            <TabContent label="NOTES" currentTab={currentTab}>
              <OpponentNotesContainer
                shouldInit={accessToken !== undefined && accessToken !== null}
                gameInfo={gameInfo}
                setError={setError}
                opponentNotes={opponentNotes}
                setOpponentNotes={setOpponentNotes}
              />
            </TabContent>
          </div>
        </AuthWrapper>
      </div>
    </PageStylesWrapper>
  );
}
