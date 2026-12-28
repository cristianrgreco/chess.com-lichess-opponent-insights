import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import baseline from "eslint-plugin-baseline-js";
import esx from "eslint-plugin-es-x";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import { browserSupport, bugRules } from "../../insights/eslint.shared.js";

export default defineConfig([
  globalIgnores(["dist", "test-results", "playwright-report"]),
  {
    files: ["**/*.{js,jsx,mjs}"],
    extends: [js.configs.recommended],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ["src/**/*.{js,jsx}"],
    ignores: ["src/background/**"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  bugRules,
  browserSupport({ esx, baseline, supportedFeatures: ["offscreen-canvas"] }),
  {
    files: ["src/background/**/*.js"],
    languageOptions: {
      globals: { ...globals.serviceworker, ...globals.webextensions },
    },
  },
  {
    files: ["*.js", "scripts/**/*.{js,mjs}", "tests/e2e/**/*.js"],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ["tests/e2e/**/*.js"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  {
    files: ["tests/unit/**/*.{js,jsx}", "tests/setup.js"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: { ...globals.vitest, ...globals.browser, ...globals.webextensions, ...globals.node },
    },
  },
  prettier,
]);
