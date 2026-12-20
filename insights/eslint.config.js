import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import { defineConfig } from "eslint/config";
import globals from "globals";

export default defineConfig([
  js.configs.recommended,
  { languageOptions: { globals: globals["shared-node-browser"] } },
  { files: ["scripts/**/*.js", "*.js"], languageOptions: { globals: globals.node } },
  { files: ["tests/**/*.js"], languageOptions: { globals: { ...globals.node, ...globals.vitest } } },
  prettier,
]);
