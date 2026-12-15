import { useEffect, useEffectEvent, useState } from "react";
import { api } from "@/shared";

export default function useUserAnalyticsData({ platform, gameInfo }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  const onFetchFailed = useEffectEvent((err, request) => {
    console.log("Failed to fetch user analytics", err);
    setResult({ ...request, userAnalytics: null, failed: true });
  });

  useEffect(() => {
    const abortController = new AbortController();
    const request = { gameInfo, attempt };

    console.log("Fetching user analytics");
    api
      .fetchUserAnalytics(
        platform,
        gameInfo.opponent,
        gameInfo.opponentColour,
        gameInfo.gameType,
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
  }, [platform, gameInfo, attempt]);

  const isCurrent = result?.gameInfo === gameInfo && result.attempt === attempt;

  return {
    userAnalytics: isCurrent ? result.userAnalytics : null,
    failed: isCurrent && result.failed,
    retry: () => setAttempt(attempt + 1),
  };
}
