import en from "./en.js";
import ru from "./ru.js";

export const LANGUAGES = { en, ru };
const DEFAULT_LANGUAGE = "en";
const PLACEHOLDER = /\{(\w+)(?::(\w+))?\}/g;
const UNWANTED_BREAKS = /…(?=[A-Za-z])|O-(?=O)|(?<=\d)-(?=[а-я])/g;
const WORD_JOINER = "\u2060";

const codeOf = (language) => language.toLowerCase().split("-")[0];

export const isLanguage = (code) => Object.hasOwn(LANGUAGES, code);

export function detectLanguage(languages = navigator.languages) {
  const code = codeOf(languages[0] ?? "");
  return isLanguage(code) ? code : DEFAULT_LANGUAGE;
}

export const localeOf = (code, languages = navigator.languages) =>
  languages.find((language) => codeOf(language) === code) ?? code;

export const otherLanguages = (current, languages = navigator.languages) =>
  Object.keys(LANGUAGES).filter(
    (code) => code !== current && (code === detectLanguage(languages) || languages.map(codeOf).includes(code)),
  );

export const keepWhole = (text) => text.replace(UNWANTED_BREAKS, `$&${WORD_JOINER}`);

export function createText(code) {
  const language = LANGUAGES[code];
  const plurals = new Intl.PluralRules(language.locale);

  const has = (key) => key in language.messages;
  function t(key, params = {}) {
    if (!has(key)) throw new Error(`No ${code} message called ${key}`);
    const message = language.messages[key].replace(PLACEHOLDER, (_, name, form) => {
      const value = form ? language.pieces[params[name]]?.[form] : params[name];
      if (value === undefined || value === null) throw new Error(`${key} needs ${name}${form ? `:${form}` : ""}`);
      return String(value);
    });
    return keepWhole(message);
  }
  const tCount = (key, count, params = {}) => t(`${key}_${plurals.select(count)}`, { count, ...params });

  return { code, language, has, t, tCount };
}

export const sentenceCase = (text) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
