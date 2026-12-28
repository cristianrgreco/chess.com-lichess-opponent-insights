import { startEngine } from "../../../insights/scripts/engine.js";
import { prepareExplaining } from "./explain-game.mjs";
import { openCode } from "./open-code.mjs";

const LINE = 7;

const link = URL.parse(process.argv[2] ?? "");
const code = await openCode();
const { decodeGame } = await code.load("insights/src/handoff.js");
const [, site, id] = link?.pathname.split("/") ?? [];
const game = link && decodeGame({ site, id, hash: link.hash });
if (!game) {
  console.error('usage: explain-link.mjs "<link to a game on the website, with everything after its #>"');
  process.exit(2);
}

const { moveName } = await code.load("site/src/text/describe.js");
const explain = await prepareExplaining(code.load);
const engine = await startEngine();
const { analysis, checks, sentences } = await explain(game, engine);

console.log(sentences.join("\n"));
for (const { ply, before, after, isTurn, reason } of analysis.moments) {
  const { kind, bestMoves, replyMoves, isDiscovery } = reason;
  console.log(
    `\n${moveName(game, ply)}, ${Math.round(before)}% to ${Math.round(after)}%${isTurn ? ", turning point" : ""}`,
  );
  console.log(`  ${kind}${isDiscovery ? ", discovered attack" : ""}`);
  console.log(`  best:  ${bestMoves.slice(0, LINE).join(" ")}`);
  console.log(`  reply: ${replyMoves.slice(0, LINE).join(" ")}`);
  console.log(`  ${game.positions[ply]}`);
}
console.log(checks.length > 0 ? `\nFailed a check: ${checks.join("; ")}` : "\nNo check failed.");
engine.stop();
await code.close();
process.exit(0);
