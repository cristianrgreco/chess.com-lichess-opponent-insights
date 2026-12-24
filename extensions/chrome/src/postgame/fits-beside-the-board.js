const LONGEST_TEXT = 85;
const LONG_TITLE = 28;
const LONGEST_TEXT_UNDER_A_LONG_TITLE = { en: LONGEST_TEXT, ru: 65 };

export const fitsBesideTheBoard = ({ title, text }, language) =>
  text.length <= (title.length > LONG_TITLE ? LONGEST_TEXT_UNDER_A_LONG_TITLE[language] : LONGEST_TEXT);
