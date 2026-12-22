import { recordMetrics } from "../core/metrics.js";

const SITES = { chesscom: "Chesscom", lichess: "Lichess" };
const TEST_PLAYERS =
  /^(?:thibault|DrNykterstein|penguingim1|ci-smoke-test|Hikaru|leanbeansteenmachine|no_such_user_.*)$/i;
const ACCESS_TOKEN_REJECTED = 401;

export function recordLookup({ platform, username }, { status, ms }) {
  if (!Object.hasOwn(SITES, platform) || TEST_PLAYERS.test(username ?? "") || status === ACCESS_TOKEN_REJECTED) return;
  const site = SITES[platform];
  if (status === 200) recordMetrics({ [`${site}LookupTime`]: ms });
  else if (status === 400 || status === 404) recordMetrics({ RejectedLookups: 1 });
  else recordMetrics({ [`${site}Failures`]: 1 });
}
