# backend/

Django 5.2, GraphQL (Ariadne), PostGIS, Redis, Celery. The root `CLAUDE.md` is loaded with this file: its rules are not repeated here.
Structure, layers, the order lifecycle and money — `../docs/architecture/backend.md`.

## Commands (from `backend/`)

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                              # DATABASE_URL, REDIS_URL; example in .env.example
python manage.py migrate
python manage.py compilemessages --ignore=.venv   # needs gettext; .mo files are not in git
python manage.py seed_demo                        # demo data; `--full` adds menus and orders
uvicorn config.asgi:application --reload --port 8000
```

Before committing (the same as the `backend` job in `.github/workflows/ci.yml`):

```bash
ruff check .
lint-imports
python manage.py makemigrations --check --dry-run
python tools/extract_enatega_ops.py --check ../apps contract
python tools/validate_contract.py
pytest --cov=apps --cov-fail-under=87
```

- Contract: after you edit a gql document in `apps/`, run
  `python tools/extract_enatega_ops.py ../apps contract` (`graphql-core` is in `requirements.txt`),
  then `validate_contract.py`. Do not edit `contract/` by hand.
- Translations: `python tools/translations.py`, then `compilemessages`. Details — `../docs/development/code-style.md`.
- Tests and how to run them: `../docs/development/testing.md`.

## Where things are

| What | Where |
|---|---|
| GraphQL schema | `apps/api/schema.graphql` |
| Resolvers | `apps/api/resolvers/` (`customer.py`, `rider.py`, `store.py`, `office.py`, `subscriptions.py`) |
| Input parsers, serializers | `apps/api/inputs.py`, `apps/api/serializers.py` |
| Order rules and transitions | `apps/orders/services.py`, `apps/orders/models.py` |
| Order side effects | `apps/orders/events.py`, `apps/orders/tasks.py` |
| Courier and store wallet | `apps/delivery/wallet.py` |
| Settings, Celery schedule | `config/settings.py` |
| Tests | `tests/`, fixtures — `tests/conftest.py` |

## Traps

- **Do not move imports inside functions between `orders` and `delivery` to the top.** That makes a
  cycle and the modules fail to load. The list of places — `../docs/architecture/backend.md`, section 1.
- **GraphQL input is scalars.** Input types are declared as `scalar` and parsed in
  `apps/api/inputs.py`: the app can send an extra key or skip a needed one. A new input field: add
  the parser there and a test next to `tests/test_arch3_inputs.py`.
- **Wrap every resolver that can raise a user error in `@guarded`** (`apps/api/resolvers/common.py`).
  Otherwise the client gets `Internal server error` instead of a clear text.
- **Lists with `limit` go only through `window()` and `paginate()`** from `apps/api/resolvers/common.py`: they cap the page at
  `MAX_PAGE_SIZE` or the given `maximum`. A custom `[:limit]` from the client is a hole.
- **Client IP only through `client_ip` (`apps/api/views.py`), that is `REMOTE_ADDR`.** Do not read
  `X-Forwarded-For`: any client can set it and bypass the login limits.
- **A new model with money or permissions goes into auditlog:** `CoreConfig.ready` in `apps/core/apps.py`.
- **Edit translations in the `T` dict in `tools/translations.py`, not in `.po` by hand:** the next
  run of the script overwrites `msgstr`. The script does not add a new `msgid`: the procedure is in
  `../docs/development/i18n.md`.
- **`ruff format` is not configured.** Do not format whole files: the diff becomes unreadable. Run only `ruff check .`.
- **A new `apps.api` import from a domain app fails CI (`lint-imports`); do not add an entry to the `.importlinter` allowlist.**
- **Migrations in `apps/*/migrations` are excluded from `ruff`**, and CI checks them with `makemigrations --check`.
- **Tests need a real PostGIS.** SQLite and plain PostgreSQL do not work: geo fields and `select_for_update`.
- **Without `REDIS_URL` Celery runs in eager mode** (tasks run at once, in process): that is how the
  tests work. Details — `../docs/architecture/backend.md`, section 6.

## Read when you touch

| What | Document |
|---|---|
| Login, tokens, permissions | `docs/auth.md` (inside `backend/`) |
| `Dockerfile`, compose, environment, backups | `docs/deploy.md` (inside `backend/`) |
| Schema, contract, input parser | `../docs/architecture/graphql-contract.md` |
| Code style and translations | `../docs/development/code-style.md` |
