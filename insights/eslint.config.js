import js from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import baseline from "eslint-plugin-baseline-js";
import esx from "eslint-plugin-es-x";
import { defineConfig } from "eslint/config";
import globals from "globals";
import { browserSupport, bugRules } from "./eslint.shared.js";

export default defineConfig([
  js.configs.recommended,
  bugRules,
  browserSupport({ esx, baseline }),
  { languageOptions: { globals: globals["shared-node-browser"] } },
  { files: ["scripts/**/*.js", "*.js"], languageOptions: { globals: globals.node } },
  { files: ["tests/**/*.js"], languageOptions: { globals: { ...globals.node, ...globals.vitest } } },
  prettier,
]);
