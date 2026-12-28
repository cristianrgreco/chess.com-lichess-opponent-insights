import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import baseline from "eslint-plugin-baseline-js";
import esx from "eslint-plugin-es-x";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import { browserSupport, bugRules } from "../insights/eslint.shared.js";

export default defineConfig([
  globalIgnores(["dist", "dist-server", "public", "test-results", "playwright-report"]),
  {
    files: ["**/*.{js,jsx}"],
    extends: [js.configs.recommended],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  },
  {
    files: ["src/**/*.{js,jsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  bugRules,
  browserSupport({ esx, baseline, supportedFeatures: ["gpc"] }),
  { files: ["src/engine/stockfish-worker.js"], languageOptions: { globals: { STOCKFISH_SCRIPT: "readonly" } } },
  {
    files: ["src/{board,engine,game,text}/**/*.{js,jsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/",
              message:
                "The extension bundles this folder, and @/ is the extension's own src there. Use a relative import.",
            },
            {
              regex: "^\\.\\./(?!(?:board|engine|game|text)/)",
              message: "The extension bundles this folder, so it can only import from board, engine, game and text.",
            },
          ],
        },
      ],
    },
  },
  { files: ["*.js", "server/**/*.js"], languageOptions: { globals: globals.node } },
  { files: ["scripts/**/*.js"], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ["tests/**/*.{js,jsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node, ...globals.vitest } },
  },
  prettier,
]);
