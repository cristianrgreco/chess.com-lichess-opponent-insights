import path from "node:path";
import { REPO } from "./open-code.mjs";

export async function prepareExplaining(load) {
  const [{ analyseGame }, { createText }, text, { checkAdvice }, truth] = await Promise.all([
    load("insights/src/analysis.js"),
    load("site/src/text/index.js"),
    load("site/src/text/describe.js"),
    load("site/tests/support/advice-claims.js"),
    import(path.join(REPO, "insights/tests/support/truth.js")),
  ]);
  const english = createText("en");

  return async (game, engine) => {
    const analysis = await analyseGame(game, engine);
    const checks = [
      ...truth.checkHeadline(game, analysis),
      ...analysis.moments.flatMap((moment) => truth.checkReason(game, moment)),
      ...(analysis.hook ? truth.checkHook(game, analysis.hook) : []),
      ...checkAdvice(game, analysis),
    ];
    const describe = (moment) => text.describeMoment(english, game, analysis, moment).join(" ");
    const sentences = [
      `${text.describeHeadline(english, game, analysis)}.`,
      ...analysis.moments.map((moment) => `${text.moveName(game, moment.ply)}: ${describe(moment)}`),
      `Next time: ${text.describeAdvice(english, game, analysis)}`,
    ];
    return { analysis, checks, sentences };
  };
}
