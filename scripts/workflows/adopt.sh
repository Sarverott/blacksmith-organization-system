#!/usr/bin/env bash
# A bot's branch made ready to adopt (issue #55): <branch> (dev/dependabot) takes <into>
# (development) in, its docs export follows docs/uv.lock (a bot moves the lock, never the
# export Read the Docs installs), and the pull request <branch> → <into> is opened, or the
# open one follows. A pull request opened with the workflow's token starts no workflow, so
# its checks are started here; a person adopts it.
# Usage: adopt.sh <branch> <into>
source "$(dirname "$0")/_common.sh"
branch="${1:?branch, e.g. dev/dependabot}"
into="${2:?into, e.g. development}"

bot_identity
# the version of package.json and its lock merges by BOS (.gitattributes)
git config merge.bos-version.driver 'node src/cli.ts flow merge-version %O %A %B'
git fetch origin "$branch" "$into"
git checkout -B "$branch" "origin/$branch"
git merge --no-edit -m "chore(merge): $into into $branch" "origin/$into"

uv export --project docs --locked --no-hashes --no-header --no-annotate --no-emit-project \
  -o docs/requirements.txt
if ! git diff --quiet -- docs/requirements.txt; then
  git add docs/requirements.txt
  git commit -m "build(docs): the Read the Docs export follows uv.lock"
fi
git push origin "$branch"

if git diff --quiet "origin/$into" HEAD; then
  echo "$branch holds nothing $into lacks: no pull request"
  exit 0
fi
number=$(gh pr list --head "$branch" --base "$into" --state open --json number --jq '.[0].number // empty')
if [ -z "$number" ]; then
  url=$(gh pr create --head "$branch" --base "$into" \
    --title "build(deps): adopt the bot's updates ($branch → $into)" \
    --body "Every update merged into \`$branch\` after its checks, with \`$into\` taken in and the docs export following \`docs/uv.lock\`. A person adopts it (merge); the loop never merges a contributor's branch by itself. Made by \`scripts/workflows/adopt.sh\`.")
  number="${url##*/}"
fi
output pull-request "$number"
gh workflow run checks-on-pull-request-then-automerge.yml --ref "$branch" -f pr="$number"
