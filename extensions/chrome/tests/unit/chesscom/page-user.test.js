import { vi } from "vitest";

const { dataset } = document.documentElement;

async function readPageUser(context) {
  vi.resetModules();
  vi.stubGlobal("context", context);
  await import("@/chesscom/page-user.iife.js");
}

afterEach(() => delete dataset.caUsername);

test("passes on the name of the signed-in player, and nothing else that Chess.com keeps beside it", async () => {
  await readPageUser({ csrf: "secret", user: { id: 1, username: "MyUser", email: "me@example.com" } });

  expect({ ...dataset }).toEqual({ caUsername: "MyUser" });
});

test.each([undefined, {}, { user: null }])("passes on nothing when signed out (%j)", async (context) => {
  await readPageUser(context);

  expect({ ...dataset }).toEqual({});
});
