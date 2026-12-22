#!/bin/bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
  echo "usage: insights.sh <start> <end|now> <query>" >&2
  exit 2
fi

epoch() {
  node -e 'const t = process.argv[1]; console.log(Math.floor((t === "now" ? Date.now() : Date.parse(t)) / 1000))' "$1"
}

export AWS_REGION=eu-west-2
id=$(aws logs start-query \
  --log-group-names "/aws/lambda/${LOG_FUNCTION:-chess-analytics-prod-fetchUserAnalytics}" \
  --start-time "$(epoch "$1")" --end-time "$(epoch "$2")" \
  --query-string "$3" --query queryId --output text)

while :; do
  out=$(aws logs get-query-results --query-id "$id" --output json)
  status=$(jq -r .status <<<"$out")
  [[ "$status" == Running || "$status" == Scheduled ]] || break
  sleep 2
done

if [[ "$status" != Complete ]]; then
  echo "query $status" >&2
  exit 1
fi
jq -r '
  [.results[] | map(select(.field != "@ptr") | {(.field): .value}) | add] as $rows
  | select($rows != [])
  | (reduce $rows[] as $row ([]; . + (($row | keys_unsorted) - .))) as $fields
  | $fields, ($rows[] | [.[$fields[]] | if . == null or . == "" then "-" else . end])
  | @tsv
' <<<"$out"
