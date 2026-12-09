import { useEffect, useEffectEvent, useState } from "react";

export default function useLichessAuth({ port, user, setError }) {
  const [accessToken, setAccessToken] = useState(null);

  const onAuthFailed = useEffectEvent(() => setError?.("Failed to authorise with Lichess."));

  useEffect(() => {
    function listener(message) {
      switch (message.action) {
        case "GET_LICHESS_ACCESS_TOKEN":
          if (message.payload) {
            console.log("Found access token");
            setAccessToken(message.payload.value);
          } else {
            console.log("Access token not found");
            setAccessToken(undefined);
          }
          break;
        case "AUTH_LICHESS":
          if (message.payload) {
            setAccessToken(message.payload.value);
          } else {
            onAuthFailed();
          }
          break;
      }
    }

    console.log("Adding access token listener to port");
    port.onMessage.addListener(listener);

    console.log("Fetching access token");
    port.postMessage({ action: "GET_LICHESS_ACCESS_TOKEN" });

    return () => {
      console.log("Removing access token listener from port");
      port.onMessage.removeListener(listener);
    };
  }, [port]);

  function startAuthFlow() {
    port.postMessage({ action: "AUTH_LICHESS", payload: { user } });
  }

  function clearAccessToken() {
    port.postMessage({ action: "CLEAR_LICHESS_ACCESS_TOKEN" });
    setAccessToken(undefined);
  }

  return { accessToken, startAuthFlow, clearAccessToken };
}
