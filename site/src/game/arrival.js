import { unpackAnswers } from "@insights/answers.js";
import { decodeGame } from "@insights/handoff.js";

export const ARRIVAL_FLAGS = ["from", "card", "move", "answers", "version", "why"];

export function readArrival({ site, id, hash }) {
  const flags = new URLSearchParams(hash.slice(1));
  const isFromCard = flags.get("from") === "card";
  const isFromExtension = isFromCard || flags.has("card");
  const carried = decodeGame({ site, id, hash });
  const cardAnswers = carried && unpackAnswers(carried, flags.get("answers"));
  return {
    carried,
    cardAnswers,
    cardKind: isFromExtension ? (cardAnswers ? "answered" : "unanswered") : null,
    isFromCard,
    isFromExtension,
    isExample: flags.has("example"),
    side: flags.get("side"),
    focus: isFromCard && flags.has("move") ? Number(flags.get("move")) : null,
  };
}
