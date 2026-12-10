#!/usr/bin/env bash
# Releases the release branch on a Docker Compose VPS. Run it from cron every few
# minutes: it builds a new commit only after the CI workflow passed it, and goes
# back to the previous images if the new ones do not become healthy.
# A commit reaches the VPS when someone, having checked it on UAT, moves the
# branch to it:  git push origin <commit>:release
#   DEPLOY_FORCE=true auto-deploy.sh    # now, without asking CI, retrying a failure
set -Eeuo pipefail

# All in braces: updating the checkout changes this file, so bash must read it first.
{
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
BRANCH="${DEPLOY_BRANCH:-release}"
CI_REPO="${DEPLOY_CI_REPO:-tianyanzong/tarawing}"
CI_WORKFLOW="${DEPLOY_CI_WORKFLOW:-ci.yml}"
FORCE="${DEPLOY_FORCE:-false}"
KEEP_IMAGES=3
deployed="$here/.deployed-tag"
failed="$here/.failed-tag"
waiting="$here/.ci-waiting"
log() { echo "[$(date -u +%FT%TZ)] $*"; }

exec 9>"$here/.deploy.lock"
flock -n 9 || exit 0
cd "$here"

git -C "$repo" fetch --quiet origin "$BRANCH"
sha="$(git -C "$repo" rev-parse "origin/$BRANCH")"
tag="${sha:0:12}"
previous="$(cat "$deployed" 2>/dev/null || true)"
[[ "$previous" == "$tag" ]] && exit 0
if [[ "$FORCE" != true && "$(cat "$failed" 2>/dev/null || true)" == "$tag" ]]; then exit 0; fi

# passed, failed or pending: the newest run of the workflow for this commit.
ci_status() {
  curl -fsS --max-time 15 -H 'accept: application/vnd.github+json' -A auto-deploy \
    "https://api.github.com/repos/$CI_REPO/actions/workflows/$CI_WORKFLOW/runs?head_sha=$sha&branch=$BRANCH&event=push&per_page=20" |
    python3 -c '
import json, sys
runs = [r for r in json.load(sys.stdin)["workflow_runs"] if r["head_sha"] == sys.argv[1]]
latest = max(runs, key=lambda r: r["run_number"], default=None)
if latest is None or latest["status"] != "completed":
    print("pending")
else:
    print("passed" if latest["conclusion"] == "success" else "failed")
' "$sha"
}

if [[ "$FORCE" != true ]]; then
  status="$(ci_status)" || status=unknown
  if [[ "$status" != passed ]]; then
    # Said once for each commit and answer, not every few minutes.
    if [[ "$(cat "$waiting" 2>/dev/null || true)" != "$tag $status" ]]; then
      log "Not deploying $tag: CI is $status."
      echo "$tag $status" >"$waiting"
    fi
    exit 0
  fi
fi
rm -f "$waiting"

if [[ -n "$(git -C "$repo" status --porcelain --untracked-files=no)" ]]; then
  log "Not deploying $tag: the checkout has local changes."
  exit 1
fi

log "Deploying $tag."
git -C "$repo" merge --quiet --ff-only "$sha"
running="$(sed -n 's/^IMAGE_TAG=//p' .env)"
set_tag() { sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env; }

# Nginx is recreated each time: Git replaces its config file, which a running
# container would not see.
start() {
  docker compose up -d --wait --wait-timeout 180 "$@" &&
    docker compose up -d --no-deps --force-recreate web
}

set_tag "$tag"
if docker compose build && start; then
  echo "$tag" >"$deployed"
  rm -f "$failed"
  log "Deployed $tag. Previous: ${running:-none}."
else
  echo "$tag" >"$failed"
  log "Deployment of $tag failed."
  if [[ -n "$running" && "$running" != "$tag" ]]; then
    set_tag "$running"
    log "Going back to $running."
    start --no-build
  fi
  exit 1
fi

# Old images are large; the newest few stay for going back by hand.
for image in tarawing-server tarawing-client; do
  docker images "$image" --format '{{.Tag}}' | tail -n "+$((KEEP_IMAGES + 1))" |
    while read -r old; do docker rmi "$image:$old" >/dev/null || true; done
done
exit 0
}
