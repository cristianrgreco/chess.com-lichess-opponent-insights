import { vi } from "vitest";
import manifest from "../../manifest.json" with { type: "json" };
import { createI18n, LANGUAGES, readMessages } from "../chrome-messages.js";

const PLURAL_FORM = /_(?:zero|one|two|few|many|other)$/;
const LONGEST_NAME = 75;
const LONGEST_DESCRIPTION = 132;

const names = (messages) => Array.from(new Set(Object.keys(messages).map((name) => name.replace(PLURAL_FORM, ""))));
const placeholdersOf = (messages) =>
  Object.fromEntries(
    Object.entries(messages).map(([name, { placeholders }]) => [name.replace(PLURAL_FORM, ""), placeholders]),
  );
const usedPlaceholders = (message) => Array.from(message.matchAll(/\$(\w+)\$/g), ([, name]) => name.toLowerCase());

function pluralFormsFor(language) {
  const rules = new Intl.PluralRules(language);
  return new Set(Array.from({ length: 200 }, (_, count) => rules.select(count)));
}

async function loadIn(language, modulePath) {
  vi.resetModules();
  vi.stubGlobal("chrome", { i18n: createI18n(language) });
  return import(modulePath);
}

test("there is English and Russian", () => {
  expect(LANGUAGES.toSorted()).toEqual(["en", "ru"]);
  expect(manifest.default_locale).toEqual("en");
});

describe.each(LANGUAGES)("in %s", (language) => {
  const messages = readMessages(language);
  const english = readMessages("en");

  test("has the same messages and placeholders as English", () => {
    expect(names(messages)).toEqual(names(english));
    expect(placeholdersOf(messages)).toEqual(placeholdersOf(english));
  });

  test("fills every placeholder with one whole value", () => {
    const contents = Object.values(messages).flatMap(({ placeholders = {} }) => Object.values(placeholders));

    expect(contents.filter(({ content }) => !/^\$[1-9]$/.test(content))).toEqual([]);
  });

  test("uses every placeholder", () => {
    for (const [name, { message, placeholders = {} }] of Object.entries(messages)) {
      expect([name, usedPlaceholders(message).toSorted()]).toEqual([name, Object.keys(placeholders).toSorted()]);
    }
  });

  test("has exactly the plural forms that the language uses", () => {
    const forms = Map.groupBy(
      Object.keys(messages).filter((name) => PLURAL_FORM.test(name)),
      (name) => name.replace(PLURAL_FORM, ""),
    );

    expect(forms.size).toBeGreaterThan(0);
    for (const [name, withForms] of forms) {
      expect(new Set(withForms)).toEqual(new Set(Array.from(pluralFormsFor(language), (form) => `${name}_${form}`)));
    }
  });

  test("names its own language, for plurals and numbers", () => {
    expect(messages.locale.message).toEqual(language);
  });

  test("fits the limits of the Chrome Web Store", () => {
    expect(messages.extensionName.message.length).toBeLessThanOrEqual(LONGEST_NAME);
    expect(messages.extensionDescription.message.length).toBeLessThanOrEqual(LONGEST_DESCRIPTION);
  });
});

describe("Russian grammar", () => {
  test.each([
    [0, "0 побед"],
    [1, "1 победа"],
    [2, "2 победы"],
    [5, "5 побед"],
    [11, "11 побед"],
    [21, "21 победа"],
    [64, "64 победы"],
  ])("counts %i wins", async (count, text) => {
    const { tCount } = await loadIn("ru", "@/shared/i18n.js");

    expect(tCount("won", count)).toEqual(text);
  });

  test("uses a decimal comma", async () => {
    const { precisePercent, secondsPerMove } = await loadIn("ru", "@/shared/format.js");

    expect(precisePercent(0.0041)).toEqual("0,4%");
    expect(secondsPerMove(5.31)).toEqual("5,3 с");
  });
});

test("English keeps its decimal point", async () => {
  const { precisePercent, secondsPerMove } = await loadIn("en", "@/shared/format.js");

  expect(precisePercent(0)).toEqual("0%");
  expect(precisePercent(0.0165)).toEqual("1.7%");
  expect(secondsPerMove(8)).toEqual("8s");
  expect(secondsPerMove(12.4)).toEqual("12s");
  expect(secondsPerMove(125)).toEqual("2:05");
});
