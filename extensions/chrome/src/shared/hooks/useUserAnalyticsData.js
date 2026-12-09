import { useEffect, useEffectEvent, useState } from "react";
import { api } from "@/shared";

export default function useUserAnalyticsData({ platform, gameInfo, setError, accessToken, onUnauthorised }) {
  const [result, setResult] = useState(null);

  const onFetchFailed = useEffectEvent((err) => {
    if (err?.status === 401 && onUnauthorised) {
      console.log("Access token rejected");
      onUnauthorised();
    } else {
      setError("Failed to fetch user analytics.");
    }
  });

  useEffect(() => {
    if (platform === "lichess" && !accessToken) {
      console.log("Not fetching user analytics");
      return;
    }

    const abortController = new AbortController();

    console.log("Fetching user analytics");
    api
      .fetchUserAnalytics(
        platform,
        gameInfo.opponent,
        gameInfo.opponentColour,
        gameInfo.gameType,
        accessToken,
        abortController.signal,
      )
      .then((userAnalytics) => {
        console.log("Fetched user analytics");
        setResult({ gameInfo, accessToken, userAnalytics });
      })
      .catch((err) => {
        if (!abortController.signal.aborted) {
          onFetchFailed(err);
        }
      });

    return () => {
      console.log("Aborting fetching user analytics");
      abortController.abort();
    };
  }, [platform, gameInfo, accessToken]);

  return result?.gameInfo === gameInfo && result.accessToken === accessToken ? result.userAnalytics : null;
}
