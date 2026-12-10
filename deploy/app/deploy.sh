#!/usr/bin/env bash
# Deploys one commit of main on the production VPS. Nothing runs it on a timer:
# the "Release to production" workflow does, over SSH, when someone starts it.
#   bash deploy.sh <commit>                     # by hand on the VPS
#   DEPLOY_FORCE=true bash deploy.sh <commit>   # without asking CI
# It deploys only a commit that CI passed, and goes back to the previous images
# if the new ones do not become healthy.
set -Eeuo pipefail

# All in braces: updating the checkout changes this file, so bash must read it first.
{
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
CI_REPO="${DEPLOY_CI_REPO:-tianyanzong/tarawing}"
CI_WORKFLOW="${DEPLOY_CI_WORKFLOW:-ci.yml}"
FORCE="${DEPLOY_FORCE:-false}"
KEEP_IMAGES=3
deployed="$here/.deployed-tag"
log() { echo "[$(date -u +%FT%TZ)] $*"; }
refuse() { log "Not deploying: $*"; exit 1; }

# The workflow's key may only run this script (authorized_keys), and what it
# asked to run arrives in SSH_ORIGINAL_COMMAND: the commit id and nothing else.
commit="${1:-}"
over_ssh=false
if [[ -z "$commit" && -n "${SSH_ORIGINAL_COMMAND:-}" ]]; then
  commit="$SSH_ORIGINAL_COMMAND"
  over_ssh=true
  FORCE=false
fi
[[ "$commit" =~ ^[0-9a-f]{7,40}$ ]] || { echo "Usage: deploy.sh <commit id>" >&2; exit 2; }

if [[ "$over_ssh" == true ]]; then
  # The full output stays here, because the Actions log is public.
  exec 3>&1 >>"$HOME/tarawing-deploy.log" 2>&1
  report() {
    if [[ "$1" == 0 ]]; then
      echo "Deployed ${commit:0:12}." >&3
    else
      echo "Not deployed: $(tail -n 1 "$HOME/tarawing-deploy.log" | cut -c1-200)" >&3
    fi
  }
  trap 'report $?' EXIT
fi

exec 9>"$here/.deploy.lock"
flock -w 600 9 || refuse "another deployment is still running."
cd "$here"

git -C "$repo" fetch --quiet origin main
sha="$(git -C "$repo" rev-parse --verify --quiet "$commit^{commit}")" || refuse "$commit is not a commit."
git -C "$repo" merge-base --is-ancestor "$sha" origin/main || refuse "$commit is not on main."
tag="${sha:0:12}"
if [[ "$(cat "$deployed" 2>/dev/null || true)" == "$tag" ]]; then
  log "$tag is already running."
  exit 0
fi

# passed, failed or pending: the newest run of the workflow for this commit.
ci_status() {
  curl -fsS --max-time 15 -H 'accept: application/vnd.github+json' -A auto-deploy \
    "https://api.github.com/repos/$CI_REPO/actions/workflows/$CI_WORKFLOW/runs?head_sha=$sha&branch=main&event=push&per_page=20" |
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
  [[ "$status" == passed ]] || refuse "CI is $status for $tag."
fi

[[ -z "$(git -C "$repo" status --porcelain --untracked-files=no)" ]] || refuse "the checkout has local changes."
git -C "$repo" merge-base --is-ancestor HEAD "$sha" ||
  refuse "$tag is older than what the server has. To go back, revert on main and release that."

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
  log "Deployed $tag. Previous: ${running:-none}."
else
  log "Deployment of $tag failed."
  if [[ -n "$running" && "$running" != "$tag" ]]; then
    set_tag "$running"
    log "Going back to $running."
    start --no-build
  fi
  refuse "the new version of $tag did not become healthy."
fi

# Old images are large; the newest few stay for going back by hand.
for image in tarawing-server tarawing-client; do
  docker images "$image" --format '{{.Tag}}' | tail -n "+$((KEEP_IMAGES + 1))" |
    while read -r old; do docker rmi "$image:$old" >/dev/null || true; done
done
exit 0
}
