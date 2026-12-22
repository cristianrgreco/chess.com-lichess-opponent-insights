import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";
import useLichessAuth, { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";

const ACCESS_TOKEN = { value: "token", expiresAt: 1 };
const CLOSED_CHANNEL = new Error("The message channel closed before a response was received");

let answers;

const openPage = async () => (await act(async () => renderHook(() => useLichessAuth({ user: "me" })))).result;

beforeEach(() => {
  answers = {
    GET_LICHESS_ACCESS_TOKEN: vi.fn(async () => ({ expired: false })),
    AUTH_LICHESS: vi.fn(async () => ({ accessToken: ACCESS_TOKEN })),
    CLEAR_LICHESS_ACCESS_TOKEN: vi.fn(async () => ({})),
  };
  vi.stubGlobal("chrome", {
    ...chrome,
    runtime: { sendMessage: ({ action, payload }) => answers[action](payload) },
  });
});

test.each([
  ["stored", async () => ({ accessToken: ACCESS_TOKEN }), CONNECTION.connected, "token"],
  ["missing", async () => ({ expired: false }), CONNECTION.connect, undefined],
  ["expired", async () => ({ expired: true }), CONNECTION.expired, undefined],
  ["unknown, because nothing answers", async () => undefined, CONNECTION.connect, undefined],
  ["unknown, because the channel closes", () => Promise.reject(CLOSED_CHANNEL), CONNECTION.connect, undefined],
])("starts from an access token that is %s", async (_, answer, connection, accessToken) => {
  answers.GET_LICHESS_ACCESS_TOKEN = answer;

  expect((await openPage()).current).toMatchObject({ connection, accessToken });
});

test("waits for the player, however long they take", async () => {
  const signIn = Promise.withResolvers();
  answers.AUTH_LICHESS.mockReturnValue(signIn.promise);
  const page = await openPage();

  act(() => void page.current.connect());
  expect(page.current.connection).toEqual(CONNECTION.waiting);
  await act(async () => signIn.resolve({ accessToken: ACCESS_TOKEN }));

  expect(page.current).toMatchObject({ connection: CONNECTION.connected, accessToken: "token" });
  expect(answers.AUTH_LICHESS).toHaveBeenCalledExactlyOnceWith({ user: "me" });
});

test.each([
  ["is refused", async () => ({})],
  ["gets no answer", async () => undefined],
  ["gets an empty answer", async () => null],
  ["loses its channel", () => Promise.reject(CLOSED_CHANNEL)],
])("can connect again after a sign-in that %s", async (_, answer) => {
  answers.AUTH_LICHESS.mockImplementationOnce(answer);
  const page = await openPage();

  await act(() => page.current.connect());
  expect(page.current.connection).toEqual(CONNECTION.refused);
  await act(() => page.current.connect());

  expect(page.current.connection).toEqual(CONNECTION.connected);
});

test.each([
  ["answers", async () => ({})],
  ["is out of reach", () => Promise.reject(CLOSED_CHANNEL)],
])("forgets a rejected access token when the background script %s", async (_, answer) => {
  answers.GET_LICHESS_ACCESS_TOKEN = async () => ({ accessToken: ACCESS_TOKEN });
  answers.CLEAR_LICHESS_ACCESS_TOKEN.mockImplementation(answer);
  const page = await openPage();

  await act(async () => page.current.expire());

  expect(answers.CLEAR_LICHESS_ACCESS_TOKEN).toHaveBeenCalledTimes(1);
  expect(page.current).toMatchObject({ connection: CONNECTION.expired, accessToken: undefined });
});
