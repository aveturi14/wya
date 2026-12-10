#!/usr/bin/env bash
# Checks a PR's title, linked issue and size (CONTRIBUTING.md, Pull requests).
# Reads TITLE, BODY, AUTHOR, ADDITIONS and DELETIONS from the environment so
# untrusted PR text is never pasted into the script. Run locally the same way.
set -u
fail=0

if [[ "$TITLE" =~ ^Revert\  ]]; then
  :
elif ! [[ "$TITLE" =~ ^(feat|fix|refactor|docs|test|chore|ci)(\([a-z0-9-]+\))?!?:\ [^[:space:]] ]]; then
  echo "::error::PR title must be a Conventional Commit, e.g. 'fix(rsvp): stop duplicate rows'. Got: $TITLE"
  fail=1
# Bots (Dependabot) write their own long titles, e.g. "bump x from 1.2.3 to 1.2.4 in the … group".
elif [[ "$AUTHOR" != *"[bot]" ]] && (( ${#TITLE} > 72 )); then
  echo "::error::PR title is ${#TITLE} characters; keep it to 72 or fewer (it becomes the squash commit message)."
  fail=1
fi

# Bots open dependency PRs without an issue.
if [[ "$AUTHOR" != *"[bot]" ]] && ! grep -Eiq '(close[sd]?|fix(e[sd])?|resolve[sd]?):? +#[0-9]+' <<<"$BODY"; then
  echo "::error::Link the issue: put 'Closes #<number>' in the PR description (one issue per PR)."
  fail=1
fi

# The Evidence section must hold something besides the template's comment (docs/TESTING.md).
if [[ "$AUTHOR" != *"[bot]" ]]; then
  evidence=$(awk '/^## Evidence/{f=1;next} /^## /{f=0} f' <<<"$BODY" | perl -0pe 's/<!--.*?-->//gs' | tr -d '[:space:]')
  if [[ -z "$evidence" ]]; then
    echo "::error::The Evidence section is empty. Paste what you ran and what it printed, or say why there is no test (docs/TESTING.md)."
    fail=1
  fi
fi

changed=$(( ADDITIONS + DELETIONS ))
# shortcut: lockfiles count towards the size; only a warning, so split by hand if it's code.
if (( changed > 400 )); then
  echo "::warning::$changed changed lines. The guide asks for under about 400 where possible; consider splitting."
fi

exit $fail
