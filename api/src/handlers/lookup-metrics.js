import { recordMetrics } from "../core/metrics.js";

const SITES = { chesscom: "Chesscom", lichess: "Lichess" };
const TEST_PLAYERS =
  /^(?:thibault|DrNykterstein|penguingim1|ci-smoke-test|Hikaru|leanbeansteenmachine|no_such_user_.*)$/i;
const ACCESS_TOKEN_REJECTED = 401;

export function recordLookup({ platform, username }, { status, ms }) {
  const site = Object.hasOwn(SITES, platform) && SITES[platform];
  if (!site || TEST_PLAYERS.test(username ?? "") || status === ACCESS_TOKEN_REJECTED) return;
  if (status === 200) recordMetrics({ [`${site}LookupTime`]: ms, [`${site}Failures`]: 0 });
  else if (status === 400 || status === 404) recordMetrics({ RejectedLookups: 1 });
  else recordMetrics({ [`${site}Failures`]: 1 });
}
