// @vitest-environment node
import { bumpPatch, compareVersions, nextVersion, parseVersion } from "../../../scripts/release/version.mjs";

test.each(["1", "1.6", "1.6.0", "1.6.0.1", "65535.0.0"])("accepts valid version %s", (version) => {
  expect(() => parseVersion(version)).not.toThrow();
});

test.each(["", "1.06.0", "v1.6.0", "1.6.0-beta", "65536.0.0", "1.2.3.4.5"])("rejects invalid version %s", (version) => {
  expect(() => parseVersion(version)).toThrow("Invalid extension version");
});

test("compares versions numerically", () => {
  expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
  expect(compareVersions("1.6", "1.6.0")).toEqual(0);
  expect(compareVersions("1.6.1", "1.7.0")).toBeLessThan(0);
});

test("bumps the patch version", () => {
  expect(bumpPatch("1.6.0")).toEqual("1.6.1");
  expect(bumpPatch("1.6")).toEqual("1.6.1");
});

describe("next version", () => {
  test("is one patch above the latest version in the store", () => {
    expect(nextVersion("1.6.0", ["1.6.0"])).toEqual("1.6.1");
    expect(nextVersion("1.6.0", ["1.6.4", "1.6.5"])).toEqual("1.6.6");
  });

  test("considers versions still in review", () => {
    expect(nextVersion("1.6.0", ["1.6.4", "1.6.7"])).toEqual("1.6.8");
  });

  test("uses the manifest version when it has been bumped by hand", () => {
    expect(nextVersion("1.7.0", ["1.6.4"])).toEqual("1.7.0");
    expect(nextVersion("2.0", ["1.6.4"])).toEqual("2.0.0");
  });

  test("ignores a manifest version that has already been released", () => {
    expect(nextVersion("1.7.0", ["1.7.0"])).toEqual("1.7.1");
  });

  test("uses the manifest version when the store has no versions", () => {
    expect(nextVersion("1.6.0", [])).toEqual("1.6.0");
  });
});
