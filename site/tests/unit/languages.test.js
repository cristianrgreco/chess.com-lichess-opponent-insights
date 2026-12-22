import { PROBLEMS } from "@/library/sites.js";
import { createText, detectLanguage, isLanguage, LANGUAGES, otherLanguages } from "@/text/index.js";

test.each([
  [["en-GB", "en"], "en", []],
  [["ru-RU", "ru", "en-US", "en"], "ru", ["en"]],
  [["ru"], "ru", []],
  [["en-US", "ru"], "en", ["ru"]],
  [["de-DE"], "en", []],
  [[], "en", []],
])("reads %s in %s and offers %s", (languages, expected, others) => {
  expect(detectLanguage(languages)).toEqual(expected);
  expect(otherLanguages(expected, languages)).toEqual(others);
});

test("offers the way back from a language that the browser didn't ask for", () => {
  expect(otherLanguages("ru", ["en-GB"])).toEqual(["en"]);
});

test("only takes a language that the website has", () => {
  expect(["en", "ru", "de", "constructor", "", null].filter(isLanguage)).toEqual(["en", "ru"]);
});

test("names every piece in every language", () => {
  const names = Object.values(LANGUAGES).flatMap(({ pieces }) => Object.values(pieces).map(({ name }) => name));

  expect(names.filter(Boolean)).toHaveLength(Object.keys(LANGUAGES).length * 6);
});

test.each(Object.keys(LANGUAGES))("says in %s what went wrong, and why", (code) => {
  const { t } = createText(code);

  for (const problem of [...Object.keys(PROBLEMS), "unknown", "engine"]) {
    for (const message of [t(`problem_${problem}`), t(`problem_${problem}Why`)]) expect(message).not.toEqual("");
  }
});
