#!/bin/bash
set -euo pipefail

if [[ $# -lt 1 || $# -gt 2 ]]; then
  echo "usage: metrics.sh <start> [end]" >&2
  exit 2
fi

start="$1"
end="${2:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"

lambda() {
  jq -n --arg id "$1" --arg function "chess-analytics-prod-$2" --arg metric "$3" --arg stat "$4" \
    '{Id: $id, MetricStat: {Metric: {Namespace: "AWS/Lambda", MetricName: $metric, Dimensions: [{Name: "FunctionName", Value: $function}]}, Period: 86400, Stat: $stat}}'
}

gateway() {
  jq -n --arg id "$1" --arg metric "$2" --arg stat "$3" \
    '{Id: $id, MetricStat: {Metric: {Namespace: "AWS/ApiGateway", MetricName: $metric, Dimensions: [{Name: "ApiName", Value: "prod-chess-analytics"}]}, Period: 86400, Stat: $stat}}'
}

ours() {
  jq -n --arg id "$1" --arg metric "$2" --arg stat "$3" \
    '{Id: $id, MetricStat: {Metric: {Namespace: "chess-analytics-prod", MetricName: $metric}, Period: 86400, Stat: $stat}}'
}

queries=$(
  {
    lambda calls fetchUserAnalytics Invocations Sum
    lambda errors fetchUserAnalytics Errors Sum
    lambda throttles fetchUserAnalytics Throttles Sum
    lambda p50_ms fetchUserAnalytics Duration p50
    lambda p95_ms fetchUserAnalytics Duration p95
    lambda max_ms fetchUserAnalytics Duration Maximum
    gateway api_requests Count Sum
    gateway api_4xx 4XXError Sum
    gateway api_5xx 5XXError Sum
    gateway api_p95_ms Latency p95
    ours chesscom_ok ChesscomLookupTime SampleCount
    ours lichess_ok LichessLookupTime SampleCount
    ours chesscom_failed ChesscomFailures Sum
    ours lichess_failed LichessFailures Sum
    ours rejected RejectedLookups Sum
    ours visitors Visitors SampleCount
    ours new_visitors Visitors Sum
    ours cards_opened CardsWithStockfish SampleCount
    ours analysis_p90_ms AnalysisTime p90
    ours analysis_failed AnalysisFailures Sum
    ours answers UsefulExplanations SampleCount
    ours answers_yes UsefulExplanations Sum
  } | jq -s .
)

AWS_REGION=eu-west-2 aws cloudwatch get-metric-data \
  --metric-data-queries "$queries" --start-time "$start" --end-time "$end" --output json |
  jq -r '
    .MetricDataResults as $results
    | ($results | map(.Id)) as $ids
    | [$results[] | .Id as $id | [.Timestamps, .Values] | transpose[] | {day: .[0][:10], id: $id, value: (.[1] | round)}]
    | group_by(.day)
    | (["day"] + $ids | @tsv),
      (.[] | (map({(.id): .value}) | add) as $values | [.[0].day] + [$ids[] | $values[.] // "-"] | @tsv)
  ' | column -t
