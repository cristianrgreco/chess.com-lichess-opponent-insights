import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const OPPONENT_NOTES_TABLE = "opponent_notes";

let docClient;

export function getDocClient() {
  if (!docClient) {
    const client = new DynamoDBClient({
      region: "eu-west-2",
      ...(process.env.DYNAMODB_ENDPOINT ? localConfig(process.env.DYNAMODB_ENDPOINT) : {}),
    });

    docClient = DynamoDBDocumentClient.from(client);
  }

  return docClient;
}

function localConfig(endpoint) {
  return {
    endpoint,
    credentials: {
      accessKeyId: "local",
      secretAccessKey: "local",
    },
  };
}
