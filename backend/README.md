# Muallim backend

FastAPI + PostgreSQL API for Muallim. Architecture: [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).

## Quick start (local)

Requirements: Python 3.12, Docker with Compose.

```bash
# 1. Configuration (from the repository root). Edit .env: set a real POSTGRES_PASSWORD
#    and use the same password in DATABASE_URL and TEST_DATABASE_URL.
cp .env.example .env

# 2. Database: PostgreSQL 16 on 127.0.0.1:5434 (creates muallim_dev and muallim_test)
docker compose up -d db

# 3. Python environment
cd backend
python3.12 -m venv .venv
.venv/bin/pip install -e ".[dev]"

# 4. Migrations and API (http://127.0.0.1:8010/api/v1/health)
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:create_app --factory --reload --port 8010
```

Or run everything in Docker (API on `127.0.0.1:8010`):

```bash
docker compose up -d db
docker compose build api
docker compose run --rm api alembic upgrade head   # explicit; the API never migrates on startup
docker compose up -d api
```

Run the migration command again whenever a new migration is added (after `git pull`).
`/api/v1/health` checks only the database connection, not the schema version: confirm with
`docker compose run --rm api alembic current`.

If `python3.12 -m venv` fails with "ensurepip is not available", install `python3.12-venv`,
or create the venv with `--without-pip` and bootstrap pip from a wheel.

## Checks (run before every commit)

```bash
cd backend
.venv/bin/python -m pytest          # needs the db container; uses TEST_DATABASE_URL (*_test only)
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/mypy                      # strict
```

## Layout

```
app/
  main.py          application factory (create_app), middleware, routers
  core/            config (env settings), errors (standard envelope), logging, request ID
  db/              declarative base (naming convention), engine + session dependency
  api/v1/          routers under /api/v1
  schemas/         Pydantic models (APIModel forbids unknown fields)
  services/        business logic (no FastAPI imports)
  models/          SQLAlchemy models (none yet; added per user story)
alembic/           migrations (0001 = empty baseline)
tests/unit/        pure logic
tests/integration/ real PostgreSQL, TestClient, migrations, Docker Compose
```

## Dependency choices

| Need | Library | Why |
|---|---|---|
| JWT | **PyJWT** 2.15 | Maintained and minimal; HS256 only. Replaces python-jose (slow maintenance, past CVEs). |
| Password hashing | **bcrypt** 5.1 (used directly) | Maintained. passlib is unmaintained and breaks with bcrypt ≥ 4.1. |
| DB driver | **psycopg** 3.3 (binary) | Current PostgreSQL driver for SQLAlchemy 2.x. |
| Test HTTP client | **httpx2** | Starlette 1.10 deprecates `httpx` for `TestClient`. |

PyJWT and bcrypt are declared now and used from MU-004/MU-005.

## Error format

Every non-2xx response:

```json
{"error": {"code": "NOT_FOUND", "message": "…", "details": [], "request_id": "…"}}
```

Stack traces, SQL, submitted values and configuration are never returned.
