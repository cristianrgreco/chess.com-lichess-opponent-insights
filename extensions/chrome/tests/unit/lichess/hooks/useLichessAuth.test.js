import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import useLichessAuth, { CONNECTION, findConnection } from "@/lichess/hooks/useLichessAuth.js";
import { createStorageArea } from "../../chrome-storage.js";

const HOUR_MS = 60 * 60 * 1000;
const ACCESS_TOKEN = { value: "token", expiresAt: Date.now() + 24 * HOUR_MS };
const CLOSED_CHANNEL = new Error("The message channel closed before a response was received");

const storedToken = (accessToken) => createStorageArea({ lichessAccessToken: JSON.stringify(accessToken) });
const expiringIn = (ms) => storedToken({ value: "token", expiresAt: Date.now() + ms });

let sendMessage;

function openPage(savedConnection = { state: CONNECTION.connect }) {
  return renderHook(() => useLichessAuth({ user: "me", savedConnection })).result;
}

function stubExtension(sync) {
  sendMessage = vi.fn(async () => ({ accessToken: ACCESS_TOKEN }));
  vi.stubGlobal("chrome", { ...chrome, runtime: { sendMessage }, storage: { sync } });
}

beforeEach(() => stubExtension(createStorageArea()));

test.each([
  ["stored", storedToken(ACCESS_TOKEN), { state: CONNECTION.connected, accessToken: "token" }],
  ["missing", createStorageArea(), { state: CONNECTION.connect }],
  ["valid for two more hours", expiringIn(2 * HOUR_MS), { state: CONNECTION.connected, accessToken: "token" }],
  ["about to expire", expiringIn(HOUR_MS / 2), { state: CONNECTION.expired }],
  ["expired", expiringIn(-1000), { state: CONNECTION.expired }],
  ["stored without its end", storedToken({ value: "token" }), { state: CONNECTION.expired }],
  ["out of reach", undefined, { state: CONNECTION.connect }],
])("finds an access token that is %s, without the background script", async (_, storage, connection) => {
  stubExtension(storage);

  expect(await findConnection()).toEqual(connection);
  expect(sendMessage).not.toHaveBeenCalled();
});

test("waits for the player, however long they take", async () => {
  const signIn = Promise.withResolvers();
  sendMessage.mockReturnValue(signIn.promise);
  const page = openPage();

  act(() => void page.current.connect());
  expect(page.current.connection).toEqual(CONNECTION.waiting);
  await act(async () => signIn.resolve({ accessToken: ACCESS_TOKEN }));

  expect(page.current).toMatchObject({ connection: CONNECTION.connected, accessToken: "token" });
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ action: "AUTH_LICHESS", payload: { user: "me" } });
});

test.each([
  ["is refused", async () => ({})],
  ["gets no answer", async () => undefined],
  ["gets an empty answer", async () => null],
  ["loses its channel", () => Promise.reject(CLOSED_CHANNEL)],
])("can connect again after a sign-in that %s", async (_, answer) => {
  sendMessage.mockImplementationOnce(answer);
  const page = openPage();

  await act(() => page.current.connect());
  expect(page.current.connection).toEqual(CONNECTION.refused);
  await act(() => page.current.connect());

  expect(page.current.connection).toEqual(CONNECTION.connected);
});

test.each([
  ["", storedToken(ACCESS_TOKEN)],
  [" when the browser's storage is out of reach", undefined],
])("forgets a rejected access token%s", async (_, storage) => {
  stubExtension(storage);
  const page = openPage({ state: CONNECTION.connected, accessToken: "token" });

  await act(async () => page.current.expire());

  expect(storage?.items ?? {}).toEqual({});
  expect(page.current).toMatchObject({ connection: CONNECTION.expired, accessToken: undefined });
});
