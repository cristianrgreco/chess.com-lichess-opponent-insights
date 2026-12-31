#!/bin/bash
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo "usage: check.sh <start> [end]" >&2
  exit 2
fi

folder=$(dirname "$0")
source "$folder/show-queries.sh" "$@"

test_players='/(?i)^(thibault|DrNykterstein|penguingim1|ci-smoke-test|Hikaru|leanbeansteenmachine|no_such_user_.*)$/'
player='parse @message /"platform":"(?<platform>[a-z]+)"/
  | parse @message /"username":"(?<player>[^"]+)"/
  | parse @message /"gameType":"(?<type>[^"]+)"/'

store_version() {
  curl -s "https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=140.0&x=id%3Dldopalelffalhfdpfnljnepkglbocdgg%26uc" |
    grep -o '<updatecheck[^>]*' | grep -o 'version="[^"]*"'
}

runs() {
  gh run list --workflow "$1" "${@:2}" --limit 8
}

ask "Releases" "a draft isn't out yet" gh release list --limit 4
ask "In the store now" "the version that it gives to new players" store_version
ask "Live tests" "nightly and manual runs" runs live.yml
ask "API deploys" "each with its smoke test" runs api.yml --branch main
ask "Website deploys" "each with its smoke test" runs website.yml --branch main
ask "Totals each day" "without the live tests from chesscom_ok on, and with them before it" "$folder/metrics.sh" "$@"

show "Responses each day" "day, status, how many, ms: typical, slowest 5%; with the live tests" \
  'filter @message like /Responded/
  | parse @message "Responded * in * ms" as status, ms
  | stats count(*) as n, pct(ms, 50) as p50, pct(ms, 95) as p95 by bin(1d) as day, status
  | sort day, status'
show "Failed requests from real players" "site, status, player, speed, how many" \
  "filter @message like /Request received|Responded/
  | $player
  | parse @message /Responded (?<status>\d+) in/
  | stats earliest(platform) as site, earliest(player) as who, earliest(type) as game_type, max(status) as code by @requestId
  | filter code != 200 and not (who =~ $test_players)
  | stats count(*) as n by site, code, who, game_type
  | sort n desc"
show "Errors in our code, newest first" "when, request, message" \
  'filter @message like /ERROR/ | sort @timestamp desc | display @timestamp, @requestId, @message | limit 10'
LOG_FUNCTION=chess-analytics-site-prod-receiveReport show "Errors in the website's code" "message, page, browser, blank page, controlled by a program, times, where in the script, latest build, last seen" \
  'filter event = "error" | stats count(*) as n, latest(at), latest(build), latest(@timestamp) by message, where, browser, isBlank, isAutomated | sort n desc | limit 20'
show "Upstream problems" "kind, how many; with the live tests" \
  'filter @message like /timed out|responded with|Continuing without|Settled for|Gave up with|ERROR/
  | parse @message /(?<kind>timed out|responded with \d+|Continuing without|Settled for|Gave up with|ERROR)/
  | stats count(*) as n by kind
  | sort n desc'
show "Response times by site" "site, whether they're the live tests, how many, ms: typical, slowest 10%" \
  "filter @message like /Request received|Responded/
  | $player
  | parse @message /Responded (?<status>\d+) in (?<ms>\d+) ms/
  | stats earliest(platform) as site, earliest(player) as who, max(ms) as duration, max(status) as code by @requestId
  | filter code = 200
  | stats count(*) as n, pct(duration, 50) as p50, pct(duration, 90) as p90 by site, who =~ $test_players as test
  | sort site, test"
show "Slowest responses to real players" "request, when, site, speed, status, ms" \
  "filter @message like /Request received|Responded/
  | $player
  | parse @message /Responded (?<status>\d+) in (?<ms>\d+) ms/
  | stats earliest(@timestamp) as t, earliest(platform) as site, earliest(player) as who, earliest(type) as game_type, max(status) as code, max(ms) as duration by @requestId
  | filter not (who =~ $test_players)
  | sort duration desc
  | fields fromMillis(t) as at
  | display @requestId, at, site, game_type, code, duration
  | limit 10"
show "Why Chess.com lookups took over 5 s" "months read, how many, ms, all typical: the whole lookup, waiting for ratings, for the list of months, for the months, and the rest, which is downloading and reading the games" \
  "filter @message like /Request received|Responded|answered \d+ in|timed out after/
  | $player
  | parse @message /Responded (?<status>\d+) in (?<ms>\d+) ms/
  | parse @message /\/stats (answered \d+ in|timed out after) (?<stats_ms>\d+) ms/
  | parse @message /\/archives (answered \d+ in|timed out after) (?<list_ms>\d+) ms/
  | parse @message /games\/\d+\/\d+ (answered \d+ in|timed out after) (?<month_ms>\d+) ms/
  | stats earliest(platform) as site, earliest(player) as who, max(ms) as duration, max(stats_ms) as ratings, max(list_ms) as list, sum(month_ms) as reading, count(month_ms) as months by @requestId
  | filter site = 'chesscom' and duration > 5000 and not (who =~ $test_players)
  | fields duration - ratings - list - reading as rest
  | stats count(*) as n, pct(duration, 50) as whole, pct(ratings, 50) as for_ratings, pct(list, 50) as for_list, pct(reading, 50) as for_months, pct(rest, 50) as the_rest by months
  | sort months"
show "Containers with slow Lichess lookups" "how many over 5 s, ms: typical, slowest; from, to; several in one container mean an address that Lichess slows" \
  "filter @message like /Request received|Responded/
  | $player
  | parse @message /Responded (?<status>\d+) in (?<ms>\d+) ms/
  | stats earliest(@timestamp) as t, earliest(platform) as site, earliest(player) as who, max(ms) as duration by @requestId, @logStream
  | filter site = 'lichess' and duration > 5000 and not (who =~ $test_players)
  | stats count(*) as n, pct(duration, 50) as p50, max(duration) as slowest, min(t) as first, max(t) as last by @logStream
  | sort n desc
  | fields fromMillis(first) as from_time, fromMillis(last) as to_time
  | display n, p50, slowest, from_time, to_time
  | limit 10"
show "Requests to Chess.com and Lichess" "a timeout counts as the time when we gave up; games/2 is a month of Chess.com games; with the live tests" \
  'filter @message like /answered \d+ in|timed out after/
  | parse @message /(?<site>chesscom|lichess) https:\S+?\/(?<endpoint>stats|games\/archives|games\/2|games\/user|perf|rating-history)/
  | parse @message /(answered \d+ in|timed out after) (?<ms>\d+) ms/
  | stats count(*) as n, pct(ms, 50) as p50, pct(ms, 99) as p99, pct(ms, 99.9) as p999, max(ms) as slowest, sum(ms > 2000) as over_2s, sum(ms > 3000) as over_3s, sum(ms > 5000) as over_5s by site, endpoint
  | sort site, endpoint'
show "Opponents of real players" "site, speed, rating, lookups" \
  "filter @message like /Request received|Opponent rating/
  | $player
  | parse @message /Opponent rating: (?<band>\S+)/
  | stats earliest(platform) as site, earliest(player) as who, earliest(type) as game_type, latest(band) as rating by @requestId
  | filter ispresent(rating) and not (who =~ $test_players)
  | stats count(*) as n by site, game_type, rating
  | sort site, game_type, n desc"
show_all
