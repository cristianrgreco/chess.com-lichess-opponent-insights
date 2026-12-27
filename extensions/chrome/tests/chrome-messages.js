import fs from "node:fs";
import path from "node:path";

const LOCALES_PATH = path.resolve(import.meta.dirname, "..", "_locales");

export const LANGUAGES = fs.readdirSync(LOCALES_PATH);

export const readMessages = (language) =>
  JSON.parse(fs.readFileSync(path.join(LOCALES_PATH, language, "messages.json"), "utf8"));

export const createI18n = (language) => ({ getMessage: (name) => readMessages(language)[name].message });
