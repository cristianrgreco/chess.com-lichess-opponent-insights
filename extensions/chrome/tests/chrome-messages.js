import fs from "node:fs";
import path from "node:path";

const LOCALES_PATH = path.resolve(import.meta.dirname, "..", "_locales");

export const LANGUAGES = fs.readdirSync(LOCALES_PATH);

export const readMessages = (language) =>
  JSON.parse(fs.readFileSync(path.join(LOCALES_PATH, language, "messages.json"), "utf8"));

export function createI18n(language) {
  const messages = readMessages(language);
  return {
    getMessage(name, substitutions = []) {
      if (!messages[name]) {
        throw new Error(`No ${language} message called ${name}`);
      }
      const { message, placeholders = {} } = messages[name];
      return message.replace(/\$(\w+)\$/g, (_, placeholder) => {
        const [, position] = placeholders[placeholder.toLowerCase()].content.match(/^\$(\d)$/);
        return substitutions[position - 1];
      });
    },
  };
}
