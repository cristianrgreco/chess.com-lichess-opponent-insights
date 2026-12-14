import { useEffect, useEffectEvent, useState } from "react";
import { api } from "@/shared";

export default function useUserAnalyticsData({ platform, gameInfo, accessToken, onUnauthorised }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  const onFetchFailed = useEffectEvent((err, request) => {
    if (err?.status === 401 && onUnauthorised) {
      console.log("Access token rejected");
      onUnauthorised();
    } else {
      setResult({ ...request, userAnalytics: null, failed: true });
    }
  });

  useEffect(() => {
    if (platform === "lichess" && !accessToken) {
      console.log("Not fetching user analytics");
      return;
    }

    const abortController = new AbortController();
    const request = { gameInfo, accessToken, attempt };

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
        setResult({ ...request, userAnalytics, failed: false });
      })
      .catch((err) => {
        if (!abortController.signal.aborted) {
          onFetchFailed(err, request);
        }
      });

    return () => {
      console.log("Aborting fetching user analytics");
      abortController.abort();
    };
  }, [platform, gameInfo, accessToken, attempt]);

  const isCurrent = result?.gameInfo === gameInfo && result.accessToken === accessToken && result.attempt === attempt;

  return {
    userAnalytics: isCurrent ? result.userAnalytics : null,
    failed: isCurrent && result.failed,
    retry: () => setAttempt(attempt + 1),
  };
}
