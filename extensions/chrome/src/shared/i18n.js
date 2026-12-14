export const t = (key, ...values) => chrome.i18n.getMessage(key, values.map(String));

export const locale = t("locale");

const pluralRules = new Intl.PluralRules(locale);

export const tCount = (key, count, ...values) => t(`${key}_${pluralRules.select(count)}`, count, ...values);

export const tSide = (colour) => t(colour === "white" ? "asWhite" : "asBlack");
