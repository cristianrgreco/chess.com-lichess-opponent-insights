#!/bin/bash
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo "usage: usage.sh <start> [end]" >&2
  exit 2
fi

export LOG_FUNCTION=chess-analytics-site-prod-receiveReport
people='coalesce(isAutomated, 0) = 0'
source "$(dirname "$0")/../check-production/show-queries.sh" "$@"

show "Visitors each day" "day, visitors, new, first this week, first this month, on a phone, with the extension" \
  "filter event = 'visit' and $people | stats count(*), sum(isNew), sum(isFirstThisWeek), sum(isFirstThisMonth), sum(isPhone), sum(hasExtension) by bin(1d) as day | sort day"
show "Visitors who came back" "weeks since their first visit, visits" \
  "filter event = 'visit' and $people and isNew = 0 | stats count(*) by weeks | sort weeks"
show "Where they came from" "source, visitors, new" \
  "filter event = 'visit' and $people | stats count(*) as n, sum(isNew) by from | sort n desc | limit 30"
show "Browsers and systems" "browser, system, visitors, of whom new, controlled by a program" \
  'filter event = "visit" | stats count(*) as n, sum(isNew), sum(isAutomated) by browser, system | sort n desc | limit 40'
show "Browser versions, each browser once a month" "browser, version, browsers, of which with the extension" \
  'filter event = "visit" and ispresent(browser) and coalesce(isAutomated, 0) = 0 | parse browser /^(?<name>\D+) (?<version>[\d.]+)$/ | stats sum(isFirstThisMonth), sum(isFirstThisMonth and hasExtension) by name, version | sort name, version'
show "Processor cores" "cores (8 is 8 or more), visitors" \
  "filter event = 'visit' and $people and ispresent(cores) | stats count(*) as n by cores | sort cores"
show "Languages" "language, visitors" \
  "filter event = 'visit' and $people | stats count(*) as n by language | sort n desc"
show "Ratings" "site, rating from, visitors" \
  'filter event = "player" | stats count(*) by site, rating | sort site, rating'
show "Speeds" "site, speed, visitors" \
  'filter event = "player" | stats count(*) as n by site, speed | sort n desc'
show "What gets used" "part, visitors a day, of whom 2 times or more, 5 or more, 10 or more, times in all" \
  'filter event = "use" and name not like /^problem_/ | stats sum(isFirstToday) as n, sum(reaches2), sum(reaches5), sum(reaches10), sum(times) by name | sort n desc'
show "What went wrong for them" "problem, visitors, times" \
  'filter event = "use" and name like /^problem_/ | stats sum(isFirstToday) as n, sum(times) by name | sort n desc'
show "Games we couldn't get" "problem, site, what it answered, times, last seen" \
  "filter event = 'problem' and $people | stats count(*) as n, latest(@timestamp) by problem, site, answer | sort n desc"
show "Reports that we refused" "which, times, last seen" \
  'filter event = "refused" | stats count(*) as n, latest(@timestamp) by type | sort n desc'
show "Cards opened" "extension, with Stockfish, why not, cards" \
  'filter event = "card" | stats count(*) as n by version, hasStockfish, why | sort n desc'
show "How long analysing takes" "stories shown, ms until then: typical, slowest 10%, analyses finished, ms in all: typical, slowest 10%" \
  "filter event = 'analysis' and $people | stats sum(storyMs >= 0), pct(storyMs, 50), pct(storyMs, 90), sum(ms >= 0), pct(ms, 50), pct(ms, 90)"
show "How long analysing takes, by the device's cores" "cores (8 is 8 or more), stories shown, ms until then: typical, slowest 10%" \
  "filter event = 'analysis' and $people and storyMs >= 0 | stats count(*), pct(storyMs, 50), pct(storyMs, 90) by cores | sort cores"
show "How long analysing takes, by what the card's link brought" "card (answered, unanswered, unread or none), analyses, stories shown, ms until then: typical, slowest 10%" \
  "filter event = 'analysis' and $people and ispresent(cardKind) and cardKind != 'unknown' | stats count(*) as n, sum(storyMs >= 0), pct(storyMs, 50), pct(storyMs, 90) by cardKind | sort n desc"
show "Who left before the analysis ended" "whether they saw the story, cores, players, ms until they left: typical, slowest 10%" \
  "filter event = 'analysis' and $people and leftMs >= 0 | stats count(*) as n, pct(leftMs, 50), pct(leftMs, 90) by storyMs >= 0 as sawStory, cores | sort n desc"
for part in cardKind cores; do
  show "Who left, and who came back, by $part" "whether they saw the story, whether they had stayed 10 s, $part, left for another tab or for good, of whom came back, ms away: typical, went to another page of ours" \
    "filter event in ['analysis', 'return'] and $people and leftMs >= 0 and ispresent(cardKind) and cardKind != 'unknown' | stats sum(leftTo = 'elsewhere'), sum(event = 'return'), pct(awayMs, 50), sum(leftTo = 'page') by storyMs >= 0 as sawStory, leftMs >= 10000 as stayed, $part | sort sawStory, stayed, $part"
done
show "How long a tried move waits for Stockfish's answer" "whether Stockfish was there already, cores, moves tried, answered, ms until then: typical, slowest 10%, left first, ms until then: typical, longest, left after 10 s or more (the rest failed)" \
  "filter event = 'answer' and $people | stats count(*) as n, sum(ms >= 0), pct(ms, 50), pct(ms, 90), sum(leftMs >= 0), pct(leftMs, 50), max(leftMs), sum(leftMs >= 10000) by hadStockfish, cores | sort n desc"
show "Explanations, by kind" "kind, answers, useful" \
  'filter event = "feedback" and coalesce(isAddedNote, 0) = 0 | stats count(*) as n, sum(isUseful) by kind | sort n desc'
show "What wasn't useful, and every note, newest first" "when, useful, kind, position, explanation, reasons, move, note" \
  'filter event = "feedback" and (isUseful = 0 or note != "") | sort @timestamp desc | display @timestamp, isUseful, kind, position, sentence, reasons, move, note | limit 40'
show_all
