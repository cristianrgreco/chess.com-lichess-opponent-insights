import { useEffect, useState } from "react";
import { api } from "@/shared";

export default function useUserAnalyticsData({ platform, gameInfo, setError, accessToken, onUnauthorised }) {
  const [userAnalytics, setUserAnalytics] = useState(null);

  useEffect(() => {
    if (platform === "lichess" && !accessToken) {
      console.log("Not fetching user analytics");
      return;
    }

    const abortController = new AbortController();

    console.log("Fetching user analytics");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the previous opponent's analytics while the new ones load
    setUserAnalytics(null);
    api
      .fetchUserAnalytics(
        platform,
        gameInfo.opponent,
        gameInfo.opponentColour,
        gameInfo.gameType,
        accessToken,
        abortController.signal,
      )
      .then((response) => {
        console.log("Fetched user analytics");
        setUserAnalytics(response);
      })
      .catch((err) => {
        if (abortController.signal.aborted) {
          return;
        }
        if (err?.status === 401 && onUnauthorised) {
          console.log("Access token rejected");
          onUnauthorised();
        } else {
          setError("Failed to fetch user analytics.");
        }
      });

    return () => {
      console.log("Aborting fetching user analytics");
      abortController.abort();
    };
    // Only re-fetch for a new game or token: onUnauthorised and setError are callbacks, and clearAccessToken isn't memoised
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform, gameInfo, accessToken]);

  return userAnalytics;
}
