import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { getDocClient, OPPONENT_NOTES_TABLE } from "../core/dynamodb.js";
import { errorResponse, response, withResponseLog } from "./responses.js";
import { isUsername, trimmed } from "./validation.js";

export const MAX_NOTES_LENGTH = 10_000;

export const getOpponentNotes = withResponseLog(async function getOpponentNotes(event) {
  const params = event.queryStringParameters ?? {};
  const username = trimmed(params.username);
  const opponentName = trimmed(params.opponentName);
  console.log(`Get opponent notes: ${JSON.stringify({ username, opponentName })}`);

  if (!isUsername(username) || !isUsername(opponentName)) {
    return errorResponse(400, "username and opponentName are required");
  }

  const dbResponse = await getDocClient().send(
    new GetCommand({
      TableName: OPPONENT_NOTES_TABLE,
      Key: { username, opponent_name: opponentName },
    }),
  );

  return response(200, { notes: dbResponse.Item?.notes });
});

export const createOrUpdateOpponentNotes = withResponseLog(async function createOrUpdateOpponentNotes(event) {
  let body;
  try {
    body = JSON.parse(event.body ?? "");
  } catch {
    return errorResponse(400, "Body must be JSON");
  }

  const username = trimmed(body?.username);
  const opponentName = trimmed(body?.opponentName);
  const notes = body?.notes;
  console.log(`Save opponent notes: ${JSON.stringify({ username, opponentName, notesLength: notes?.length })}`);

  if (!isUsername(username) || !isUsername(opponentName)) {
    return errorResponse(400, "username and opponentName are required");
  }
  if (typeof notes !== "string") {
    return errorResponse(400, "notes must be a string");
  }
  if (notes.length > MAX_NOTES_LENGTH) {
    return errorResponse(400, `notes must be at most ${MAX_NOTES_LENGTH} characters`);
  }

  await getDocClient().send(
    new PutCommand({
      TableName: OPPONENT_NOTES_TABLE,
      Item: { username, opponent_name: opponentName, notes },
    }),
  );

  return response(200);
});
