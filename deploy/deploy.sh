#!/usr/bin/env bash
# Deploys the latest `main` on the VPS: pull, build, restart, wait until healthy (or go back to the
# previous version if the new one is not), clean up.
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

  # Keep the image that is running now, to go back to it if the new version fails its health check.
  # One extra image stays on disk: the next deploy moves this tag and prunes the image it leaves.
  local rollback=""
  if docker image inspect mudron-app:latest >/dev/null 2>&1; then
    docker tag mudron-app:latest mudron-app:previous
    rollback=yes
  fi

  # The old container keeps serving during the build; a failed build changes nothing.
  "${compose[@]}" build

  if ! "${compose[@]}" up -d --wait --wait-timeout 180; then
    # The failed version's log stays on the server: this output is public.
    (umask 077; docker logs --tail 300 mudron > /root/mudron-failed-deploy.log 2>&1 || true)
    echo "The new version did not become healthy. Its log: /root/mudron-failed-deploy.log on the server."
    if [ -n "$rollback" ]; then
      echo "Going back to the previous version."
      docker tag mudron-app:previous mudron-app:latest
      if "${compose[@]}" up -d --no-build --force-recreate --wait --wait-timeout 180; then
        echo "The previous version is running again."
      else
        echo "The previous version did not come back either. On the server, run: docker ps -a; docker logs --tail 100 mudron"
      fi
    fi
    exit 1
  fi

  # Without this, old images and the build cache grow by about 1 GB per deploy.
  docker image prune -f
  docker builder prune -f
  echo "Deployed $(git log -1 --format='%h %s')"
}

main
exit
