export function ask({ analysis, sentences, checks }) {
  return {
    says: analysis.story.headline?.kind ?? null,
    wrong: checks,
    detail: sentences.join(" "),
  };
}
