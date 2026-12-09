import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

export default defineConfig([
  globalIgnores(["dist", "test-results", "playwright-report"]),
  {
    files: ["**/*.{js,jsx,mjs}"],
    extends: [js.configs.recommended],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Allow `const { omitted, ...rest } = object` to drop a property
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    // The content scripts and their React components
    files: ["src/**/*.{js,jsx}"],
    ignores: ["src/background/**"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  {
    // The extension's service worker
    files: ["src/background/**/*.js"],
    languageOptions: {
      globals: { ...globals.serviceworker, ...globals.webextensions },
    },
  },
  {
    // Build, release and test tooling, and the config files
    files: ["*.js", "scripts/**/*.{js,mjs}", "tests/e2e/**/*.js"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    // Playwright runs these callbacks in the page, e.g. page.evaluate(() => document.title)
    files: ["tests/e2e/**/*.js"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  {
    // Vitest runs with `globals: true` and jsdom (see vitest.config.js); some tests cover the Node release scripts
    files: ["tests/unit/**/*.{js,jsx}", "tests/setup.js"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: { ...globals.vitest, ...globals.browser, ...globals.webextensions, ...globals.node },
    },
  },
  // Last, to turn off the rules that conflict with Prettier
  prettier,
]);
