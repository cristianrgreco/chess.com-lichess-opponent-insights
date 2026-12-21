import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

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
  { files: ["*.js", "server/**/*.js"], languageOptions: { globals: globals.node } },
  { files: ["scripts/**/*.js"], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ["tests/**/*.{js,jsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node, ...globals.vitest } },
  },
  prettier,
]);
