const TEXTS = import.meta.glob("../../_locales/*/messages.json", { eager: true, import: "default" });

export const locale = chrome.i18n.getMessage("locale");

const messages = TEXTS[`../../_locales/${locale}/messages.json`];
const pluralRules = new Intl.PluralRules(locale);

export function t(key, ...values) {
  const { message, placeholders } = messages[key];
  return message.replace(/\$(\w+)\$/g, (_, name) => {
    const [, position] = placeholders[name.toLowerCase()].content;
    return values[position - 1];
  });
}

export const tCount = (key, count, ...values) => t(`${key}_${pluralRules.select(count)}`, count, ...values);

export const tSide = (colour) => t(colour === "white" ? "asWhite" : "asBlack");
