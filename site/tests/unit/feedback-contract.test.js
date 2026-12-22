import { LONGEST_NOTE, REASONS } from "@/usage/contract.js";
import { describeCard } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { receiveReport } from "../../server/receive-report.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";

test("the server accepts feedback about every explanation the website can give", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const refused = [];

  for (const { id } of readableGames()) {
    const { game, analysis } = await analyseRecorded(id);
    for (const moment of [null, ...analysis.moments]) {
      for (const language of Object.keys(LANGUAGES)) {
        const ply = moment?.ply ?? analysis.story.turn;
        const view = { mode: "game", selected: moment?.ply ?? null };
        const about = moment ?? analysis.moments.find(({ isTurn }) => isTurn);
        const card = describeCard(createText(language), game, analysis, {
          view,
          moment: about,
          quiz: null,
          reply: null,
        });
        const report = {
          type: "feedback",
          isUseful: false,
          reasons: REASONS,
          note: "a".repeat(LONGEST_NOTE),
          kind: about?.reason.kind ?? analysis.story.kind,
          position: game.positions[ply ?? game.positions.length - 1],
          move: game.moves[ply]?.san ?? null,
          language,
          sentence: [card.heading, ...card.sentences].join(" "),
        };
        const { statusCode } = await receiveReport({ body: JSON.stringify(report) });
        if (statusCode !== 204) refused.push(report);
      }
    }
  }

  expect(refused).toEqual([]);
}, 60_000);
