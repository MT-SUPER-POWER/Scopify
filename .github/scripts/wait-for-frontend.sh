#!/usr/bin/env bash
# Platform setup starts concurrently with the shared build. The latest jobs
# view also includes a successful producer when only failed jobs are rerun.
set -euo pipefail
endpoint="repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/jobs?filter=latest"
failures=0
while true; do
  if ! status=$(gh api "$endpoint" --jq '
    .jobs[] | select(.name | endswith("Build shared frontend and release notes")) |
    .conclusion // .status'); then
    failures=$((failures + 1))
    if (( failures >= 3 )); then exit 1; fi
    sleep 5
    continue
  fi
  failures=0
  case "$status" in
    success) exit 0 ;;
    ""|queued|pending|waiting|requested|in_progress) sleep 5 ;;
    *) echo "::error::Shared frontend job ended with $status"; exit 1 ;;
  esac
done
