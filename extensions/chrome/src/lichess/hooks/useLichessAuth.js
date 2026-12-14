import { useEffect, useState } from "react";

export const CONNECTION = {
  checking: "checking",
  connect: "connect",
  waiting: "waiting",
  refused: "refused",
  expired: "expired",
  connected: "connected",
};

const toConnected = ({ value }) => ({ state: CONNECTION.connected, accessToken: value });

export default function useLichessAuth({ port, user }) {
  const [connection, setConnection] = useState({ state: CONNECTION.checking });

  useEffect(() => {
    function listener({ action, payload, expired }) {
      if (action === "GET_LICHESS_ACCESS_TOKEN") {
        console.log(payload ? "Found access token" : "Access token not found");
        setConnection(payload ? toConnected(payload) : { state: expired ? CONNECTION.expired : CONNECTION.connect });
      } else if (action === "AUTH_LICHESS") {
        setConnection(payload ? toConnected(payload) : { state: CONNECTION.refused });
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

  function connect() {
    setConnection({ state: CONNECTION.waiting });
    port.postMessage({ action: "AUTH_LICHESS", payload: { user } });
  }

  function expire() {
    setConnection({ state: CONNECTION.expired });
    port.postMessage({ action: "CLEAR_LICHESS_ACCESS_TOKEN" });
  }

  return { connection: connection.state, accessToken: connection.accessToken, connect, expire };
}
