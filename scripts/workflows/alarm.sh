#!/usr/bin/env bash
# A red branch is loud: one open issue says so (opened by the first failed run, a
# comment from every next one); the first green run closes it. development went red on
# 2026-12-02 and nobody saw it for twelve days (almanac: bot-major-breaks-npm-ci).
# Usage: alarm.sh red|green <branch> <run URL>
source "$(dirname "$0")/_common.sh"
state="${1:?red or green}"
branch="${2:?branch}"
run="${3:?run URL}"
title="\`$branch\` is red"

number=$(gh issue list --state open --limit 200 --json number,title \
  --jq "map(select(.title == \"$title\"))[0].number // empty")
case "$state" in
  red)
    if [ -n "$number" ]; then
      gh issue comment "$number" --body "Still red: $run"
    else
      gh issue create --title "$title" --body "The checks of \`$branch\` failed: $run

This issue stays open while \`$branch\` is red and closes by itself on the first green run (\`scripts/workflows/alarm.sh\`). Look for the cause in the almanac first: \`bos almanac recall \"<events>\"\`."
    fi
    ;;
  green)
    if [ -n "$number" ]; then
      gh issue close "$number" --reason completed --comment "Green again: $run"
    fi
    ;;
  *)
    echo "alarm.sh: red or green, not $state" >&2
    exit 2
    ;;
esac
