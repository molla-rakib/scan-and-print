# Production: mudron.org on the VPS

One Ubuntu VPS (161.97.151.186, Docker) hosts mudron.org and eshopbd.site. They share one MongoDB and
one Caddy; each app runs in its own compose project.

```
/var/www/infra          shared: Caddy (80/443, HTTPS for every domain) + MongoDB 8 (auth, 1 GB cache)
  docker-compose.yml    = deploy/infra/docker-compose.yml
  Caddyfile             = deploy/infra/Caddyfile
  eshopbd.override.yml  = deploy/eshopbd.override.yml
  .env                  MONGO_ROOT_PASSWORD, ESHOPBD_DB_PASSWORD, MUDRON_DB_PASSWORD
/var/www/mudron         this repo; docker-compose.prod.yml (repo root) runs the app as `mudron` on the infra network
  .env                  production env (APP_URL=https://mudron.org, MONGODB_URI → mongo:27017/mudron)
/var/www/eshopbd-site   eshopbd's own repo (app, Redis, MinIO); its .env sets COMPOSE_FILE so its own
                        mongo/caddy services are off and it joins the infra network
/root/backups           dumps taken during the move (Atlas, eshopbd, the removed agency-os demo)
```

Every container joins the external Docker network `infra`. Caddy reaches the apps by name
(`mudron:3000`, `eshopbd-app:3000`, `eshopbd-minio:9000`); never name a service plain `app` on that
network, or two apps would answer to the same DNS name.

Each app has its own MongoDB user that can only use its own database
(`mongodb://mudron:<pw>@mongo:27017/mudron?authSource=admin`). MongoDB has no published port.

## Deploying an update

Push to `main`, then on GitHub: **Actions → Deploy → Run workflow** (branch `main`). Nothing deploys on
push. The button connects to the VPS and runs `deploy/deploy.sh`, which pulls `main`, builds, restarts the
app, waits until it is healthy and deletes the previous image and build cache.

The build takes about 2 minutes; the old container keeps serving until the new one starts, and a failed
build changes nothing. If the new version starts but is not healthy, the run turns red and the site needs a
fix: look at `docker logs --tail 100 mudron`, or `git revert` the commit, push and deploy again.

The same thing by hand:

```bash
ssh root@161.97.151.186 bash /var/www/mudron/deploy/deploy.sh
```

For a new agent release, run `agent/release.ps1` locally first and commit `public/downloads`.

### Setting up the Deploy button (once)

1. Push `deploy/deploy.sh` and `.github/workflows/deploy.yml` to `main`.
2. On the VPS, get the script and make a key that can do nothing except run it:

   ```bash
   cd /var/www/mudron && git pull
   ssh-keygen -t ed25519 -N "" -C github-actions-mudron -f /root/mudron-deploy-key
   printf '\nrestrict,command="bash /var/www/mudron/deploy/deploy.sh" %s\n' \
     "$(cat /root/mudron-deploy-key.pub)" >> /root/.ssh/authorized_keys
   cat /root/mudron-deploy-key
   ```

3. On GitHub: Settings → Secrets and variables → Actions → **New repository secret**, name
   `DEPLOY_SSH_KEY`, value: everything the last command printed, including the BEGIN and END lines.
4. Delete the key from the VPS: `rm /root/mudron-deploy-key /root/mudron-deploy-key.pub`.

To turn the button off, remove the `github-actions-mudron` line from `/root/.ssh/authorized_keys`. The repo
is public, so the run logs are too: `deploy.sh` must not print `.env` values or app logs.

## Common tasks

```bash
# Logs
docker logs -f mudron
cd /var/www/infra && docker compose logs -f caddy

# After editing the Caddyfile
cd /var/www/infra && docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile

# Mongo shell / backup of the Mudron database
cd /var/www/infra && . ./.env
docker compose exec mongo mongosh -u root -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin
docker compose exec -T mongo mongodump -u root -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin \
  --db mudron --archive --gzip > /root/backups/mudron-$(date +%F).archive.gz

# Restore (replaces the collections in the archive)
docker compose exec -T mongo mongorestore -u root -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin \
  --archive --gzip --drop < /root/backups/mudron-YYYY-MM-DD.archive.gz
```

## Adding another site

Give it its own compose project on the `infra` network with a unique service name, create a MongoDB
user for its database, add a block to `/var/www/infra/Caddyfile` and reload Caddy.
