const POLYFILLED = ["array-prototype-toreversed", "array-prototype-tosorted", "map-groupby"];
const IN_EVERY_SUPPORTED_BROWSER = ["array-prototype-findlast-findlastindex"];
const NAMED_LIKE_OTHER_METHODS =
  /\/no-(iterator-prototype-|set-prototype-|arraybuffer-prototype-|resizable-and-growable-|array-prototype-with$)/;
const ALLOWED = [...POLYFILLED, ...IN_EVERY_SUPPORTED_BROWSER].map((name) => `es-x/no-${name}`);

export const bugRules = {
  rules: Object.fromEntries(
    [
      "array-callback-return",
      "no-constructor-return",
      "no-self-compare",
      "no-template-curly-in-string",
      "no-unmodified-loop-condition",
      "no-unreachable-loop",
    ].map((rule) => [rule, "error"]),
  ),
};

export const browserSupport = ({ esx, baseline, supportedFeatures = [] }) => ({
  files: ["src/**/*.{js,jsx}"],
  plugins: { "es-x": esx, "baseline-js": baseline },
  settings: { "es-x": { aggressive: true } },
  rules: {
    ...Object.fromEntries(
      Object.entries(esx.configs["flat/restrict-to-es2022"].rules).filter(
        ([rule]) => !NAMED_LIKE_OTHER_METHODS.test(rule) && !ALLOWED.includes(rule),
      ),
    ),
    "baseline-js/use-baseline": [
      "error",
      {
        available: 2022,
        includeWebApis: { preset: "auto" },
        includeJsBuiltins: { preset: "auto" },
        ignoreFeatures: ["abortsignal-timeout", "array-group", ...supportedFeatures],
      },
    ],
  },
});
