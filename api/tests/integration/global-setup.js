import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import fs from "node:fs";
import path from "node:path";
import { GenericContainer, Wait } from "testcontainers";
import yaml from "yaml";

const DYNAMODB_LOCAL_IMAGE = "amazon/dynamodb-local:3.3.2";

let container;

export async function setup(project) {
  container = await new GenericContainer(DYNAMODB_LOCAL_IMAGE)
    .withCommand(["-jar", "DynamoDBLocal.jar", "-inMemory"])
    .withExposedPorts(8000)
    // DynamoDB Local answers plain HTTP requests with a 400 once it's ready
    .withWaitStrategy(Wait.forHttp("/", 8000).forStatusCode(400))
    .start();
  const endpoint = `http://${container.getHost()}:${container.getMappedPort(8000)}`;

  // Create the tables exactly as they're defined for deployment
  const serverlessYml = yaml.parse(
    fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "serverless.yml"), "utf8"),
  );
  const client = new DynamoDBClient({
    endpoint,
    region: "eu-west-2",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  });
  for (const resource of Object.values(serverlessYml.resources.Resources)) {
    if (resource.Type === "AWS::DynamoDB::Table") {
      await client.send(new CreateTableCommand(resource.Properties));
    }
  }
  client.destroy();

  project.provide("dynamodbEndpoint", endpoint);
}

export async function teardown() {
  await container?.stop();
}
