#!/usr/bin/env bash
# hellosame checkpoint: run the tests, commit everything, tag it, push if a remote exists.
#   npm run checkpoint -- "what changed"
# A checkpoint is a tag you can always return to:  git checkout cp-YYYYMMDD-HHMM   (or: git tag -l "cp-*")
set -e
msg="${1:-checkpoint}"
echo "Running tests before checkpointing..."
if ! npm test > /tmp/hs-test.log 2>&1; then tail -25 /tmp/hs-test.log; echo; echo "Tests failed, so no checkpoint was made. Fix them first."; exit 1; fi
git add -A
git commit -q -m "$msg" || echo "(nothing new to commit)"
tag="cp-$(date +%Y%m%d-%H%M)"
git tag "$tag" && echo "Tagged $tag on branch $(git branch --show-current)"
git push -q -u origin HEAD --tags 2>/dev/null && echo "Pushed to GitHub." || echo "(not pushed: no remote or no access. Run: git push -u origin HEAD --tags)"
