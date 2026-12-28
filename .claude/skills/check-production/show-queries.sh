#!/bin/bash
set -euo pipefail

start=$1
end=${2:-now}
at_once=6
shown=0
answers=$(mktemp -d)
trap 'rm -rf "$answers"' EXIT

ask() {
  local file
  file="$answers/$(printf '%03d' "$shown")"
  printf '\n== %s\n%s\n' "$1" "$2" >"$file"
  shift 2
  shown=$((shown + 1))
  { "$@" || echo "This one failed."; } >>"$file" 2>&1 &
  if ((shown % at_once == 0)); then wait; fi
}

query() {
  "$(dirname "${BASH_SOURCE[0]}")/insights.sh" "$start" "$end" "$1" | column -t -s $'\t'
}

show() {
  ask "$1" "$2" query "$3"
}

show_all() {
  wait
  cat "$answers"/*
}
