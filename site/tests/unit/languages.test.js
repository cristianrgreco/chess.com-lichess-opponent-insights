import { detectLanguage, otherLanguages } from "@/text/index.js";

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
