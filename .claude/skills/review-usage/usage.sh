#!/bin/bash
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo "usage: usage.sh <start> [end]" >&2
  exit 2
fi

start=$1
end=${2:-now}
query="$(dirname "$0")/../check-production/insights.sh"
export LOG_FUNCTION=chess-analytics-site-prod-receiveReport

show() {
  printf '\n== %s\n%s\n' "$1" "$2"
  "$query" "$start" "$end" "$3" | column -t -s $'\t' || true
}

show "Visitors each day" "day, visitors, new, first this week, first this month, on a phone, with the extension" \
  'filter event = "visit" | stats count(*), sum(isNew), sum(isFirstThisWeek), sum(isFirstThisMonth), sum(isPhone), sum(hasExtension) by bin(1d) as day | sort day'
show "Visitors who came back" "weeks since their first visit, visits" \
  'filter event = "visit" and isNew = 0 | stats count(*) by weeks | sort weeks'
show "Where they came from" "source, visitors, new" \
  'filter event = "visit" | stats count(*) as n, sum(isNew) by from | sort n desc | limit 30'
show "Languages" "language, visitors" \
  'filter event = "visit" | stats count(*) as n by language | sort n desc'
show "Ratings" "site, rating from, visitors" \
  'filter event = "player" | stats count(*) by site, rating | sort site, rating'
show "Speeds" "site, speed, visitors" \
  'filter event = "player" | stats count(*) as n by site, speed | sort n desc'
show "What gets used" "part, visitors a day, of whom 2 times or more, 5 or more, 10 or more, times in all" \
  'filter event = "use" and name not like /^problem_/ | stats sum(isFirstToday) as n, sum(reaches2), sum(reaches5), sum(reaches10), sum(times) by name | sort n desc'
show "What went wrong for them" "problem, visitors, times" \
  'filter event = "use" and name like /^problem_/ | stats sum(isFirstToday) as n, sum(times) by name | sort n desc'
show "Errors in our code" "times, message, page, latest build, last seen" \
  'filter event = "error" | stats count(*) as n, latest(build), latest(@timestamp) by message, where | sort n desc | limit 20'
show "Explanations, by kind" "kind, answers, useful" \
  'filter event = "feedback" | stats count(*) as n, sum(isUseful) by kind | sort n desc'
show "What wasn't useful, newest first" "when, kind, position, explanation, reasons, move, note" \
  'filter event = "feedback" and isUseful = 0 | sort @timestamp desc | display @timestamp, kind, position, sentence, reasons, move, note | limit 40'
