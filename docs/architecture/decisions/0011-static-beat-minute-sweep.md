# ADR-0011: The beat schedule is static, lost timers are swept once a minute

Status: Accepted

## Context

Order reminders (an SMS to the store, "no courier") are set by tasks with `countdown`. Such a task lives
only in Redis and is lost when Redis restarts or if it could not be queued (`docs/architecture/backend.md`,
section 6). The reason for choosing a static schedule rather than a schedule in the database is not recorded in the documents.

## Decision

- `CELERY_BEAT_SCHEDULE` in `backend/config/settings.py` is a plain dict: `sweep-order-reminders` every
  60 seconds, `heartbeat` every 300 seconds, `cleanup-old-rows` daily at 03:30.
- `sweep_reminders_task` in `backend/apps/orders/tasks.py` finds overdue orders in the database and queues
  the reminders again, up to `SWEEP_BATCH` per pass. A repeated send is excluded by claiming the work.
- Beat runs as one instance: the `beat` service in `backend/docker-compose.yml`.

## Consequences

- A lost reminder timer is restored within a minute at most; the source of truth is the database, not Redis.
- Tasks can run twice (`acks_late`, retries), so they are written idempotent (P5).
- The schedule can be changed only by a code change and a rollout; it is not editable through the admin.
- Do not scale `beat` (`--scale beat=2`) and do not add `-B` to `worker`: the schedulers will duplicate tasks.

## When to revisit

The documents set no conditions.

## Related

- Principles: P4, P5 ([`principles.md`](../principles.md)); rule I6 ([`rules.md`](../../infrastructure/rules.md)).
- [`backend.md`](../backend.md), section 6; [`backend/docs/deploy.md`](../../../backend/docs/deploy.md),
  "Background jobs and data retention"; `docs/audit.md`.
- [ADR-0007](0007-single-server-compose-caddy.md).
