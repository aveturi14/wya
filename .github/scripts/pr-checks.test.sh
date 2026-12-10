#!/usr/bin/env bash
# Tests for pr-checks.sh. Run: bash .github/scripts/pr-checks.test.sh
cd "$(dirname "$0")" || exit 1
bad=0
run() { # name expected_exit title body author
  TITLE="$3" BODY="$4" AUTHOR="${5:-someone}" ADDITIONS=1 DELETIONS=1 ./pr-checks.sh >/dev/null 2>&1
  got=$?
  if [[ $got -ne $2 ]]; then echo "FAIL: $1 (exit $got, wanted $2)"; bad=1; else echo "ok: $1"; fi
}
T='fix(db): a thing'
good=$'Closes #1\n\n## Evidence\n\nnpm test: 6 pass\n\n## Not verified\n\nNothing'
empty=$'Closes #1\n\n## Evidence\n\n<!-- Output of typecheck, lint and tests. -->\n\n## Not verified\n\nNothing'
multi=$'Closes #1\n\n## Evidence\n\n<!-- a\nb -->\n\n## Not verified\n\nx'
last=$'Closes #1\n\n## Evidence\n'
none=$'Closes #1\n\n## Summary\n\nhi'
run "real evidence passes" 0 "$T" "$good"
run "template comment only fails" 1 "$T" "$empty"
run "multi-line comment only fails" 1 "$T" "$multi"
run "empty last section fails" 1 "$T" "$last"
run "missing section fails" 1 "$T" "$none"
run "bots skip the evidence rule" 0 "chore(deps): bump x" "" "dependabot[bot]"
run "missing issue link still fails" 1 "$T" $'## Evidence\n\nran it'
exit $bad
