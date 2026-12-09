import { useEffect, useState } from "react";

/**
 * Access token state: `null` while loading, `undefined` when the user needs to authorise, otherwise the token.
 */
export default function useLichessAuth({ port, user, setError }) {
  const [accessToken, setAccessToken] = useState(null);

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
            setError?.("Failed to authorise with Lichess.");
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
    // Subscribe and fetch the token once: the port and setError don't change while the app is mounted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startAuthFlow() {
    port.postMessage({ action: "AUTH_LICHESS", payload: { user } });
  }

  function clearAccessToken() {
    port.postMessage({ action: "CLEAR_LICHESS_ACCESS_TOKEN" });
    setAccessToken(undefined);
  }

  return { accessToken, startAuthFlow, clearAccessToken };
}
