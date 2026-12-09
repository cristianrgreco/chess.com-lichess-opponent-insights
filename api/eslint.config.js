import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

export default defineConfig([
  globalIgnores([".serverless", "tests/fixtures"]),
  {
    files: ["**/*.{js,mjs}"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      // Allow `const { omitted, ...rest } = object` to drop a property
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    // Vitest runs with `globals: true` (see vitest.config.js)
    files: ["tests/**/*.js"],
    languageOptions: {
      globals: globals.vitest,
    },
  },
  // Last, to turn off the rules that conflict with Prettier
  prettier,
]);
