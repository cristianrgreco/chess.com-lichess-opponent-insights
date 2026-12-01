import { createOrUpdateOpponentNotes, getOpponentNotes, MAX_NOTES_LENGTH } from "@/handlers/opponent-notes.js";

function save(username, opponentName, notes) {
  return createOrUpdateOpponentNotes({ body: JSON.stringify({ username, opponentName, notes }) });
}

async function load(username, opponentName) {
  const response = await getOpponentNotes({ queryStringParameters: { username, opponentName } });
  expect(response.statusCode).toBe(200);
  expect(response.headers["Access-Control-Allow-Origin"]).toEqual("*");
  return JSON.parse(response.body).notes;
}

test("should create opponent notes", async () => {
  const response = await save("username1", "opponent", "notes");

  expect(response.statusCode).toBe(200);
  expect(response.headers["Access-Control-Allow-Origin"]).toEqual("*");
  expect(await load("username1", "opponent")).toBe("notes");
});

test("should update opponent notes", async () => {
  await save("username2", "opponent", "notes");
  await save("username2", "opponent", "updated notes");

  expect(await load("username2", "opponent")).toBe("updated notes");
});

test("should keep notes per user and per opponent", async () => {
  await save("username3", "opponentA", "notes on A");
  await save("username3", "opponentB", "notes on B");
  await save("username4", "opponentA", "someone else's notes on A");

  expect(await load("username3", "opponentA")).toBe("notes on A");
  expect(await load("username3", "opponentB")).toBe("notes on B");
  expect(await load("username4", "opponentA")).toBe("someone else's notes on A");
});

test("should return no notes for an opponent without notes", async () => {
  expect(await load("username5", "unknown-opponent")).toBeUndefined();
});

test("should clear notes", async () => {
  await save("username6", "opponent", "notes");
  await save("username6", "opponent", "");

  expect(await load("username6", "opponent")).toBe("");
});

test("should save the longest allowed notes, with any characters", async () => {
  const notes = "♞ Plays the London, résigne tôt 🙂\n".padEnd(MAX_NOTES_LENGTH, "x");

  await save("username7", "opponent", notes);

  expect(await load("username7", "opponent")).toBe(notes);
});

test("should trim usernames", async () => {
  await save(" username8 ", "opponent\n", "notes");

  expect(await load("username8", "opponent")).toBe("notes");
});
