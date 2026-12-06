import { withResponseLog } from "@/handlers/responses.js";

test("should log the status a handler responded with and how long it took", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  const result = await withResponseLog(async () => ({ statusCode: 404 }))({});

  expect(result).toEqual({ statusCode: 404 });
  expect(log).toHaveBeenLastCalledWith(expect.stringMatching(/^Responded 404 in \d+ ms$/));
});

test("should log an error when the handler throws, and rethrow", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  await expect(
    withResponseLog(async () => {
      throw new Error("DynamoDB is down");
    })({}),
  ).rejects.toThrow("DynamoDB is down");
  expect(log).toHaveBeenLastCalledWith(expect.stringMatching(/^Responded error in \d+ ms$/));
});
