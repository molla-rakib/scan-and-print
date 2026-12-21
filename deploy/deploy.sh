#!/usr/bin/env bash
# Deploys the latest `main` on the VPS: pull, build, restart, wait until healthy, clean up.
# Run by the "Deploy" button on GitHub (.github/workflows/deploy.yml) or by hand:
#   bash /var/www/mudron/deploy/deploy.sh
#
# The repo is public, so its Actions logs are too: never print .env values or app logs here.
set -euo pipefail

# In a function, so bash reads the whole file before `git pull` can replace it.
main() {
  cd "$(dirname "${BASH_SOURCE[0]}")/.."
  local compose=(docker compose -f docker-compose.prod.yml)

  # Two deploys at once would fight over the same container.
  exec 9>/tmp/mudron-deploy.lock
  flock -n 9 || { echo "Another deploy is already running."; exit 1; }

  [ "$(git branch --show-current)" = main ] || { echo "The server's checkout is not on main."; exit 1; }
  git pull --ff-only
  echo "Deploying $(git log -1 --format='%h %s')"

  # The old container keeps serving during the build; a failed build changes nothing.
  "${compose[@]}" build

  if ! "${compose[@]}" up -d --wait --wait-timeout 180; then
    echo "The new version did not become healthy. On the server, run: docker logs --tail 100 mudron"
    exit 1
  fi

  # The previous image and build cache otherwise grow by about 1 GB per deploy.
  docker image prune -f
  docker builder prune -f
  echo "Deployed $(git log -1 --format='%h %s')"
}

main
exit
