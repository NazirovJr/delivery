# Runbook: what to do when something breaks

Format: symptom, check, action, what not to do. For the on-call person and for an agent with server access. All `docker compose` commands run on the server from `backend/` of the production stack (`/srv/delivery/backend`); staging runs from its own folder or with `-p dastras-staging`. Rules: [`rules.md`](rules.md) (I1…I18), variables: [`environments.md`](environments.md), deploy, rollback and restore: [`backend/docs/deploy.md`](../../backend/docs/deploy.md).

## Before you change anything on the server

1. Make a backup: `deploy/backup.sh`; make sure it finished with code 0 (code 3 means there is no copy off the server, I10). Check the dump with `deploy/restore_check.sh <file>`.
2. Before editing `.env`, save a copy (`cp .env .env.bak-$(date +%Y%m%d-%H%M)`); edit only the line you need. Do not copy secrets into chat or logs.
3. Read first: `docker compose ps -a`, `docker compose logs --since 30m <service>`. A restart without a reason erases evidence and drops websockets.
4. Only with the owner's explicit permission, in writing in this task: `docker compose down -v`, `docker volume rm`, `docker system prune --volumes`, `FLUSHALL`/`FLUSHDB` in Redis, `DROP DATABASE`, restoring from a dump over the production database, rolling back migrations, editing DB rows by hand, changing `DJANGO_SECRET_KEY` or `JWT_SECRET` (it logs everyone out).
5. Do not start a second `beat` and do not add `-B` to `worker` (I6). Do not publish port 8000 (I8).
6. Write down what you did and when: for the review and for the next on-call person.

## Where to look

- Logs: `docker compose logs -f --since 15m web worker beat`; separately `migrate`, `db`, `redis`, `caddy`. The format is JSON, one object per line (`ts`, `level`, `logger`, `msg`, `request_id`, `exc`); rotation is 5 files of 10 MB per container.
- Request id: every response carries an `X-Request-ID` header. Tasks queued from a request write the same id in `worker`: `docker compose logs --since 24h web worker | grep <id>`.
- Sentry (if `SENTRY_DSN` is set): events with the `request_id` tag.
- State: `docker compose ps -a`, `docker compose images` (which tag is running), `docker stats --no-stream`.

## `/health` is red or the site is unavailable

There are two health endpoints (`backend/apps/api/views.py`, routes in `config/urls.py`):

| Endpoint | What it checks | Response |
|---|---|---|
| `GET /livez` | the process answers; nothing else. The `web` healthcheck uses it | `200 {"ok": true}` |
| `GET /health` | the DB (`SELECT 1`) and, if `REDIS_URL` is set, Redis (`PING`) | `200 {"ok": true}` or `503 {"ok": false, "failed": ["db"\|"redis"]}` |

Both are excluded from the HTTPS redirect. The external monitor watches `/health`; Celery availability and stuck orders are tracked by separate signals (`deploy.md`, section "Monitoring").

- Check: `curl -s -w ' %{http_code}\n' https://<domain>/health`. From inside: `docker compose exec -T web python -c "import urllib.request as u; print(u.urlopen('http://localhost:8000/health').read())"` (on 503 Python shows `HTTPError`).
- No response at all: `docker compose ps -a`; `caddy` and `web` must be `Up`, `web` must be `healthy`. Then `docker compose logs --since 15m caddy web`.
- `failed: ["db"]`: `docker compose ps db`, `docker compose logs --since 15m db`, `docker compose exec -T db pg_isready -U dastras -d dastras`. Often this is the disk (see below) or lack of memory: `docker stats --no-stream`, `docker inspect -f '{{.State.OOMKilled}}' <container>`.
- `failed: ["redis"]`: the "Redis" section.
- `web` is not `healthy` or keeps restarting: `docker compose logs --tail 100 web`. The settings reject the start (`ImproperlyConfigured`: weak or equal `DJANGO_SECRET_KEY`/`JWT_SECRET`, `OTP_TEST_NUMBERS` without `DASTRAS_DEMO`, no `REDIS_URL`): fix `.env` (with a copy) and `docker compose up -d --wait`.
- Action: restart the failed service with `docker compose restart <service>`; after changing `.env`, `docker compose up -d --wait`.
- Do not: publish 8000 "to check"; run `docker compose down -v`; deploy a new version as a cure while the cause is unknown.
- 429 errors for all clients at once: limits are counted by the client address, and `FORWARDED_ALLOW_IPS` on `web` must equal the `caddy` address (`DASTRAS_PROXY_IP`, `172.29.77.10` by default). Compare `docker compose config | grep -E "FORWARDED_ALLOW_IPS|ipv4_address"` (I8).

## Orders are stuck in a status

- Check: `docker compose exec -T web python manage.py check_stuck_orders`. Exit code 1 and a list of orders: `PENDING` longer than 15 minutes (the store did not answer), `ACCEPTED` without a courier longer than 20, `ASSIGNED`/`PICKED` without a status change longer than 90. The thresholds are `--pending-minutes`, `--accepted-minutes`, `--transit-minutes`. The command reads only the DB and works when Redis and Celery are down.
- If many orders are stuck at once, the infrastructure is to blame, not people: `docker compose ps worker beat redis`, `docker compose logs --since 30m worker beat`. Reminders and SMS to a store are queued by Celery tasks; once a minute `beat` recreates lost ones (`sweep_reminders_task`).
- If it is one order: open it in the office or admin (`docs/office.md`), read the event journal, call the store or the courier. For "no courier" the reminder to the office repeats up to `UNASSIGNED_ALERT_MAX` times.
- Action: a status change, courier reassignment and cancellation only through the office or admin: they call the functions in `backend/apps/orders/services.py` (lock, transition check, event, wallet). If `worker` or `beat` were down, bring them up (`docker compose up -d --wait`); within a minute `beat` picks up the reminders early.
- Do not: `UPDATE orders_order SET order_status…` or an edit through `manage.py shell` that bypasses `services.py` (rule 2 of the root [`CLAUDE.md`](../../CLAUDE.md)): the lock, events and wallet are skipped. Do not start a second `beat`. Do not clear Redis "to recreate the reminders".

## Push is not delivered

- Check 1, mode: `grep PUSH_BACKEND .env`. `console` writes `PUSH …` to the log and sends nothing: on staging this is intended (I18), on production it is a configuration error.
- Check 2, logs: `docker compose logs --since 30m worker | grep -i push`. Lines `push batch of N failed` are an Expo failure (network, limit, token); `could not queue push` means the task could not be queued (Redis). The `send_pushes_task` task retries up to 5 times with a growing pause.
- Check 3, queue: the "Redis" section. If `worker` is not `Up`, pushes pile up in the queue and go out after it starts.
- Check 4, recipient: the app registered the user's Expo push token; for a courier and a store, the `new-order` channel and the `beep3.mp3` sound (rule 10).
- Action: `PUSH_BACKEND=expo` and, if needed, `EXPO_ACCESS_TOKEN` in `.env` (with a copy), then `docker compose up -d --wait`.
- Do not: turn on `expo` on staging (it would go to real customers, I18). Send push from `shell` while clients are live.

## SMS is not delivered (no login codes)

- Check 1, mode: `grep -E "SMS_BACKEND|OSONSMS|BUDGETSMS" .env | sed 's/=.*/=…/'` (do not show the values). `console` (warned about as `accounts.W001` by `manage.py check`) prints `SMS to <number>: <text>` to the log instead of sending: `docker compose logs --since 10m web worker | grep "SMS to"`.
- Check 2, provider failure: `docker compose logs --since 30m web worker | grep -i "sms via"`; the line `SMS via <provider> failed` is the provider's answer; with `failover` the second provider goes next, and the error is raised if both failed. Check the balance and login/token in the provider's console.
- Check 3, limits: a client got a "too many" refusal: `OTP_MAX_SENDS_PER_WINDOW` (3 per `OTP_SEND_WINDOW_MINUTES`, 10) and `OTP_MAX_ATTEMPTS` (5 entry attempts). This is protection, not a failure. Codes are kept for `OTP_RETENTION_DAYS` (7).
- Action: fix the keys in `.env` (with a copy), `docker compose up -d --wait`. A temporary workaround when one provider fails: `SMS_BACKEND=failover` (needs the keys of both).
- Do not: turn on `OTP_TEST_NUMBERS` in production: the server will not start, and if bypassed it would give anyone a login (I16). Turn on `DASTRAS_DEMO=1` as a workaround.

## `migrate` failed during a deploy

- Check: `docker compose ps -a` (`migrate` is not `Exited (0)`), `docker compose logs migrate`. Until `migrate` finishes with 0, `web`, `worker` and `beat` do not start (I5): the site may run on the old container or be down, see `docker compose ps`.
- Causes: the DB is unavailable or there is no space (`docker compose logs db`, `df -h`); an error in the migration itself; a conflict with data. Check that `DASTRAS_IMAGE` and the checkout are the same SHA (`docker compose images`, `git rev-parse HEAD`, I17).
- Action: fix the cause (space, DB) and repeat `docker compose up -d --wait`; `migrate` restarts by itself. If the cause is in the migration, return the previous tag and commit following the [Rollback](../../backend/docs/deploy.md#rollback) section in `deploy.md`; if the migration was already partly applied and it is not additive only, restore from the backup taken before the deploy (the [Restore a backup](../../backend/docs/deploy.md#restore-a-backup) section), only with the owner's permission.
- Do not: roll back migrations (`manage.py migrate <app> <number>`, `--fake`): migrations are additive only, rollback is not supported (rule 12 of the root `CLAUDE.md`). Run `migrate` in `web` or `worker` by hand in parallel with a deploy. Edit the `django_migrations` table.

## The disk is full

- Check: `df -h /`; `docker system df`; `du -sh backups`; `docker volume ls`; `docker compose logs db --tail 50`. Growth comes from: `backups/` (14 days of dumps and media, `BACKUP_KEEP_DAYS`), images of old tags, the `media` volume, the DB. Container logs are capped (5 × 10 MB) and do not fill the disk (I4).
- Action in order of safety: (1) make sure the last backup is on the remote (`rclone lsd <remote>:`), delete old local dumps from `backups/` by hand, keeping the latest; (2) `docker image prune` without `-a` removes only untagged images; (3) images of old tags are needed for rollback: keep the previous and the current one, delete the rest one by one with `docker image rm <tag>`; (4) enlarge the disk at the hosting provider.
- Do not: `docker system prune -a --volumes`, `docker volume rm` (`pgdata`, `redisdata`, `media`, `caddy_data` hold data and certificates), delete files inside `/var/lib/docker`, clear the `pgdata` volume "to free space". If the DB stopped because of space, free space and `docker compose up -d --wait`, do not restore the database.

## Redis is unavailable or full

Redis is the Celery queue and the websocket pub/sub. `/health` then returns 503 with `failed: ["redis"]`, and `web` stays `healthy` (its check is `/livez`).

- Check: `docker compose ps redis`; `docker compose exec redis redis-cli ping`; `docker compose exec redis redis-cli info memory | grep -E "used_memory_human|maxmemory_human"`; `docker compose exec redis redis-cli llen celery` (queue length); policy: `config get maxmemory-policy` must be `noeviction`, `config get appendonly` must be `yes` (I7).
- Unavailable: `docker compose logs --tail 100 redis`, `docker inspect -f '{{.State.OOMKilled}}' $(docker compose ps -q redis)`. Action: `docker compose up -d redis`. Data is restored from the AOF in the `redisdata` volume; lost reminders are recreated by `beat` within a minute. Then `docker compose restart web worker` (reconnects websocket subscriptions), `/health` is 200 again.
- Full (`used_memory` at `maxmemory`, `OOM command not allowed` errors in the `web` and `worker` logs): almost always the queue is growing because `worker` is down or cannot keep up. Bring `worker` up, check `docker compose logs worker`; the queue clears by itself. If memory is really short, raise `DASTRAS_REDIS_MEM` in `.env` and `--maxmemory` in `docker-compose.yml` together (the "What you need" section in `deploy.md`).
- Do not: `FLUSHALL` and `FLUSHDB` (push, SMS, reminders are lost), change `maxmemory-policy` to an evicting one, turn off `--appendonly`, delete the `redisdata` volume, `docker compose down -v`.

## Websockets do not connect

Subscriptions go to `wss://<domain>/graphql` through Caddy (`reverse_proxy web:8000`).

- Check 1: `docker compose ps web caddy`; `docker compose logs --since 15m caddy | tail -50`. Check 2: the smoke test goes through an order with a subscription: `python tools/smoke_test.py https://<domain> --phone <number> --code <code>` (on production real accounts are needed, see `deploy.md`, section 5; it creates an order, so only on staging or with the owner's consent).
- The connection closes with code 4403: the token is invalid (expired, user disabled, `token_version` changed). The client must refresh the token; this is not a server failure. The subscription ends with the error `UNAUTHENTICATED`/`Session expired`: the same, the token stopped being valid.
- Events do not arrive although the connection exists: Redis (pub/sub), the "Redis" section; then `docker compose logs web | grep "realtime publish failed"`. Limits: `GRAPHQL_WS_MAX_SUBSCRIPTIONS` (20 per connection), `GRAPHQL_WS_QUEUE_SIZE` (100).
- It does not connect only for some clients: mobile carriers have drops; the app reconnects by itself. If everyone gets 429, see `FORWARDED_ALLOW_IPS` above.
- Do not: publish port 8000 bypassing Caddy, turn off the token check, raise the subscription limits "by eye".

## The Caddy certificate is not issued

- Check: `docker compose logs --since 30m caddy | grep -i -E "error|obtain|acme|certificate"`. Conditions for issuing: the A record of `API_DOMAIN` points to the server IP (`dig +short <domain>`), ports 80 and 443 are open from outside (the hosting firewall and `ufw`), the domain in `.env` matches the real one, the `caddy` image responds (`docker compose ps caddy`).
- Action: fix DNS or the firewall and `docker compose restart caddy`; Caddy retries issuing by itself. Certificates and keys live in the `caddy_data` volume.
- Do not: delete the `caddy_data` volume (a repeated issue will hit the certificate authority's limits), change `API_DOMAIN` to `localhost`, publish other ports instead of 443. For staging behind the same server the staging domain must be different and have its own A record.

## Rolling back a version

The procedure is [`deploy.md`, section "Rollback"](../../backend/docs/deploy.md#rollback): return `DASTRAS_IMAGE` and the commit, `docker compose up -d --wait`. Migrations do not go back; when the old code does not work on the new schema, a restore from a backup is needed.

- Before the rollback: find out the previous tag (`docker compose images`, the deploy log), make a backup of the current state (`deploy/backup.sh`), tell the owner that orders after the last deploy will be lost on a restore.
- After: `docker compose ps -a` (`migrate` is `Exited (0)`, `web` is `healthy`), `docker compose images` (`web`, `worker`, `beat`, `migrate` have one tag, I17), `/health`.
- Do not: roll back to `:main` or `dastras-backend:local` (I9); roll back migrations; roll back production without checking the same tag on staging, if time allows.

## Restoring from a backup

The procedure is [`deploy.md`, section "Restore a backup"](../../backend/docs/deploy.md#restore-a-backup): stop `web`, `worker`, `beat`, recreate the DB, `pg_restore`, unpack the media, start the stack. A file from the remote is brought back with `rclone copy`. An `.age` file is decrypted first, with the private key that is kept off the server (commands in the same section).

- Before you start, required: the owner's written permission (the operation replaces the production database); a backup of the current state, even a damaged one (`deploy/backup.sh`); a check of the chosen dump with `deploy/restore_check.sh backups/<file>.dump` (it restores it into a temporary DB and deletes it at once); an understanding that orders after the dump time will be lost.
- Rehearsal: on staging or on a separate server, not on production.
- After: `docker compose up -d --wait` with the same `DASTRAS_IMAGE` tag, `/health`, `docker compose exec -T web python manage.py check_stuck_orders`, a check of the latest orders in the admin.
- Do not: restore "on top of" running `web`/`worker`/`beat`; restore a dump that did not pass `restore_check.sh`; restore a staging dump into production or the reverse; delete the source dump before confirming the system works.
