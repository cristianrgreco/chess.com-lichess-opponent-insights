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

async function ask(message) {
  try {
    return (await chrome.runtime.sendMessage(message)) ?? {};
  } catch (err) {
    console.log("Couldn't reach the background script", err);
    return {};
  }
}

export default function useLichessAuth({ user }) {
  const [connection, setConnection] = useState({ state: CONNECTION.checking });

  useEffect(() => {
    let isCurrent = true;
    ask({ action: "GET_LICHESS_ACCESS_TOKEN" }).then(({ accessToken, expired }) => {
      if (!isCurrent) return;
      setConnection(
        accessToken ? toConnected(accessToken) : { state: expired ? CONNECTION.expired : CONNECTION.connect },
      );
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  async function connect() {
    setConnection({ state: CONNECTION.waiting });
    const { accessToken } = await ask({ action: "AUTH_LICHESS", payload: { user } });
    setConnection(accessToken ? toConnected(accessToken) : { state: CONNECTION.refused });
  }

  function expire() {
    setConnection({ state: CONNECTION.expired });
    ask({ action: "CLEAR_LICHESS_ACCESS_TOKEN" });
  }

  return { connection: connection.state, accessToken: connection.accessToken, connect, expire };
}
