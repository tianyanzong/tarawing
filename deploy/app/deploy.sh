#!/usr/bin/env bash
# Deploys the release branch on the production VPS. Cron runs it every 5 minutes.
# release moves only when someone runs the 上生产 workflow (promote.yml) for a
# commit that passed CI and was checked on UAT. If the new version does not
# become healthy, the previous images are started again.
#   DEPLOY_FORCE=true bash deploy.sh    # try a version that failed once more
set -Eeuo pipefail

# All in braces: updating the checkout changes this file, so bash must read it first.
{
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
BRANCH="${DEPLOY_BRANCH:-release}"
FORCE="${DEPLOY_FORCE:-false}"
KEEP_IMAGES=3
deployed="$here/.deployed-tag"
failed="$here/.failed-tag"
log() { echo "[$(date -u +%FT%TZ)] $*"; }

exec 9>"$here/.deploy.lock"
flock -n 9 || exit 0
cd "$here"

git -C "$repo" fetch --quiet origin "+refs/heads/$BRANCH:refs/remotes/origin/$BRANCH"
sha="$(git -C "$repo" rev-parse "origin/$BRANCH")"
tag="${sha:0:12}"
[[ "$(cat "$deployed" 2>/dev/null || true)" == "$tag" ]] && exit 0
if [[ "$FORCE" != true && "$(cat "$failed" 2>/dev/null || true)" == "$tag" ]]; then exit 0; fi

if [[ -n "$(git -C "$repo" status --porcelain --untracked-files=no)" ]]; then
  log "Not deploying $tag: the checkout has local changes."
  exit 1
fi
if ! git -C "$repo" merge-base --is-ancestor HEAD "$sha"; then
  log "Not deploying $tag: $BRANCH is behind what the server has, and it does not go back."
  exit 0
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
