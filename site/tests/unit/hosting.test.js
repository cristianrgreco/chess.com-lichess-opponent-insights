// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadEnv } from "vite";
import { CONTENT_SECURITY_POLICY } from "../../vite.config.js";

const SITE = path.resolve(import.meta.dirname, "../..");
const STACK = readFileSync(path.join(SITE, "serverless.yml"), "utf8");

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
  const permissions = STACK.match(/Type: AWS::Lambda::Permission[\s\S]+?distribution\/\$\{distribution\}/g);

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
  expect(leadTo("/games", { host: "d111111abcdef8.cloudfront.net", query: "result=lost" })).toEqual([
    301,
    "https://chessgameinsights.com/games?result=lost",
  ]);
});

test("has what search engines and link previews need", () => {
  const { VITE_SITE_URL } = loadEnv("production", SITE);
  const page = readFileSync(path.join(SITE, "index.html"), "utf8").replaceAll("%VITE_SITE_URL%", VITE_SITE_URL);
  const contentOf = (name) => page.match(new RegExp(`(?:name|property)="${name}"\\s+content="([^"]+)"`))?.[1];

  for (const name of ["description", "og:title", "og:description", "og:image:alt"]) {
    expect(contentOf(name)?.length, name).toBeGreaterThan(20);
  }
  expect(contentOf("description").length).toBeLessThanOrEqual(160);
  const { origin, pathname } = new URL(contentOf("og:image"));
  expect(origin).toEqual("https://chessgameinsights.com");
  const picture = readFileSync(path.join(SITE, "public", pathname));
  expect(picture.toString("latin1", 1, 4)).toEqual("PNG");
});
