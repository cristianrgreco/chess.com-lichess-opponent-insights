import { createOrUpdateOpponentNotes, getOpponentNotes, MAX_NOTES_LENGTH } from "@/handlers/opponent-notes.js";

// Requests that pass validation are tested against DynamoDB in the integration tests

describe("get opponent notes", () => {
  test.each([
    ["no query parameters", null],
    ["no username", { opponentName: "opponent" }],
    ["no opponent name", { username: "user" }],
    ["an invalid opponent name", { username: "user", opponentName: "a/b" }],
  ])("should return 400 for %s", async (_, params) => {
    const response = await getOpponentNotes({ queryStringParameters: params });

    expect(response.statusCode).toEqual(400);
    expect(response.headers["Access-Control-Allow-Origin"]).toEqual("*");
  });
});

describe("save opponent notes", () => {
  const body = { username: "user", opponentName: "opponent", notes: "notes" };

  test.each([
    ["no body", undefined],
    ["a body that is not JSON", "notes"],
    ["a JSON body that is not an object", "null"],
    ["no username", JSON.stringify({ ...body, username: undefined })],
    ["no opponent name", JSON.stringify({ ...body, opponentName: undefined })],
    ["no notes", JSON.stringify({ ...body, notes: undefined })],
    ["notes that are not a string", JSON.stringify({ ...body, notes: { text: "notes" } })],
    ["notes that are too long", JSON.stringify({ ...body, notes: "a".repeat(MAX_NOTES_LENGTH + 1) })],
  ])("should return 400 for %s", async (_, requestBody) => {
    const response = await createOrUpdateOpponentNotes({ body: requestBody });

    expect(response.statusCode).toEqual(400);
    expect(response.headers["Access-Control-Allow-Origin"]).toEqual("*");
  });

  test("should not log the notes", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    await createOrUpdateOpponentNotes({
      body: JSON.stringify({ ...body, notes: "secret plan" + "a".repeat(MAX_NOTES_LENGTH) }),
    });

    expect(log.mock.calls.flat().join(" ")).not.toContain("secret plan");
  });
});
