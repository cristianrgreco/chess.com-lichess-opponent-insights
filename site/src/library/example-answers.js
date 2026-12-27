const ANSWERS = import.meta.glob("./example-answers/*.json", { import: "default" });

export async function readExampleAnswers({ id }) {
  try {
    return await ANSWERS[`./example-answers/${id}.json`]?.();
  } catch (err) {
    console.log("Couldn't load the example's answers", err);
    return undefined;
  }
}
