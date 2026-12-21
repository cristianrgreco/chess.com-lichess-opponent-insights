// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { CONTENT_SECURITY_POLICY } from "../../vite.config.js";

const STACK = readFileSync(path.resolve(import.meta.dirname, "../../../api/serverless.yml"), "utf8");

test("the tests run under the same security policy as the hosted site", () => {
  const [, hosted] = STACK.match(/ContentSecurityPolicy: "([^"]+)"/);

  expect(hosted).toEqual(CONTENT_SECURITY_POLICY);
});

const [, code] = STACK.match(/FunctionCode: \|\n([\s\S]+?)\n {4}\w/);
const handler = new Function(`${code}; return handler;`)();
const request = (uri, { host = "chessgameinsights.com", query } = {}) =>
  handler({ request: { uri, headers: { host: { value: host } }, rawQueryString: () => query } });

test("every path that isn't a file gets the page", () => {
  const serve = (uri) => request(uri).uri;

  expect(serve("/")).toEqual("/index.html");
  expect(serve("/lichess/abcd1234")).toEqual("/index.html");
  expect(serve("/games")).toEqual("/index.html");
  expect(serve("/assets/index-abc.js")).toEqual("/assets/index-abc.js");
  expect(serve("/engine/stockfish-19-lite-single.wasm")).toEqual("/engine/stockfish-19-lite-single.wasm");
});

test("reports go to a function that only this website can call", () => {
  const [, behaviour] =
    STACK.match(/PathPattern: \/report\n([\s\S]+?)\n {8}\w/) ?? STACK.match(/PathPattern: \/report\n([\s\S]{400})/);
  const permissions = STACK.match(/Type: AWS::Lambda::Permission[\s\S]+?distribution\/\$\{siteDistribution\}/g);

  expect(behaviour).toContain("4135ea2d-6df8-44a3-9df3-4b5a84be39ad");
  expect(STACK).toContain("AuthType: AWS_IAM");
  expect(STACK).not.toMatch(/AuthType: NONE/);
  expect(permissions).toHaveLength(2);
  expect(permissions.every((permission) => permission.includes("Principal: cloudfront.amazonaws.com"))).toBe(true);
});

test("every other address leads to the same page on the website's own", () => {
  const leadTo = (...options) => {
    const { statusCode, headers } = request(...options);
    return [statusCode, headers.location.value];
  };

  expect(leadTo("/", { host: "www.chessgameinsights.com" })).toEqual([301, "https://chessgameinsights.com/"]);
  expect(leadTo("/games", { host: "d111111abcdef8.cloudfront.net", query: "lang=ru" })).toEqual([
    301,
    "https://chessgameinsights.com/games?lang=ru",
  ]);
});
