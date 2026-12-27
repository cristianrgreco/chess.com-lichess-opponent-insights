import { useState } from "react";
import { forgetAccessToken, lastsLongEnough, readAccessToken } from "@/lichess/access-token.js";

export const CONNECTION = {
  connect: "connect",
  waiting: "waiting",
  refused: "refused",
  expired: "expired",
  connected: "connected",
};

const toConnected = ({ value }) => ({ state: CONNECTION.connected, accessToken: value });

export async function findConnection() {
  const accessToken = await readAccessToken();
  if (!accessToken) return { state: CONNECTION.connect };
  return lastsLongEnough(accessToken) ? toConnected(accessToken) : { state: CONNECTION.expired };
}

async function signIn(user) {
  try {
    return await chrome.runtime.sendMessage({ action: "AUTH_LICHESS", payload: { user } });
  } catch (err) {
    console.log("Couldn't reach the background script", err);
    return null;
  }
}

export default function useLichessAuth({ user, savedConnection }) {
  const [connection, setConnection] = useState(savedConnection);

  async function connect() {
    setConnection({ state: CONNECTION.waiting });
    const answer = await signIn(user);
    setConnection(answer?.accessToken ? toConnected(answer.accessToken) : { state: CONNECTION.refused });
  }

  function expire() {
    setConnection({ state: CONNECTION.expired });
    forgetAccessToken();
  }

  return { connection: connection.state, accessToken: connection.accessToken, connect, expire };
}
