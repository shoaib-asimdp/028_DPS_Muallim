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

## Create the Muallim account

There is no sign-up screen or endpoint. The single Muallim account is created once, on the
server, with a command that asks for the full name, login ID and password. The password is
never shown and is never accepted as a command-line argument, so it cannot end up in shell
history or process lists.

```bash
# Local virtual environment (uses DATABASE_URL from .env)
cd backend
.venv/bin/alembic upgrade head           # the users table must exist first
.venv/bin/python -m app.cli create-muallim

# Docker (dev, and production in MU-046): migrate, then create the account
docker compose run --rm api alembic upgrade head
docker compose run --rm api python -m app.cli create-muallim
```

- Login ID: 3-64 letters, digits, `.`, `_`, `+` or `-` (a phone number such as `+923001234567` works). Sign-in ignores case.
- Password: 10-72 characters (fewer if it uses non-English letters, because the limit is 72 bytes). It is stored only as a bcrypt hash.
- The Muallim chose this password, so it does not have to be changed at first sign-in.
- Running the command again fails without asking anything: the database allows only one Muallim.
- Each creation writes an `audit_logs` row (role and login ID only).

## Privacy requests: export or delete a student's data (MU-061)

A family can ask for a copy of their child's data, or for it to be deleted. Both are server commands; there is no screen or API for them. Find the student's ID with `docker compose exec db psql -U <user> -d <db> -c "SELECT id, full_name, status FROM students WHERE full_name ILIKE '%<name>%'"`.

```bash
# 1. Export (always do this first, so the family can have a copy).
#    In Docker, write to standard output; umask 077 makes the file owner-only.
(umask 077; docker compose run --rm -T api \
  python -m app.cli export-student <STUDENT_ID> --out - > <file>.json)

# 2. Delete: lists what will go, then asks you to type the student's full name
docker compose run --rm api python -m app.cli delete-student <STUDENT_ID>
```

**Export:**
- Writes JSON with:
  - the student, including the Muallim's notes;
  - their login ID and linked parents;
  - lessons, including voided ones with the reason;
  - attendance, homework, mistakes with their checks, revision, notifications.
- It never contains password hashes, tokens, internal user IDs or other students' data.
- With a file path (`--out file.json`, outside Docker), the file is created readable only by its owner and an existing file is never overwritten. With `--out -` the JSON goes to standard output and the summary to standard error.
- Hand it over securely, then delete it from the server.

**Delete:**
- In one transaction it removes:
  - the student's records and notifications;
  - their parent links;
  - their login account;
  - parent accounts that have no other child (parents with other children keep their accounts);
  - all audit history about these, including the accounts' sign-ins.
- One audit entry, `delete_student_data`, records the counts only.
- Typing anything other than the exact full name cancels with nothing changed.
- **Backups still hold the data until they expire** (30 days, MU-047). Tell the family so. Never restore an older backup without deleting the student again.
- Archiving (`status = left`) is the normal way to stop teaching a student. Delete only when asked.

## Security checks

- `.venv/bin/pip-audit --local` (backend) and `npm audit` (mobile) before each release.
- Findings and accepted risks: [SECURITY-REVIEW.md](../docs/development/SECURITY-REVIEW.md).
- Every response carries security headers (`app/core/security_headers.py`), and the access log drops query strings (`app/core/logging.py`).

## Sign-in API (MU-005 to MU-007)

| Endpoint | Notes |
|---|---|
| `POST /api/v1/auth/login` | `{login_id, password}` returns `{access_token, refresh_token, token_type: "bearer", expires_in, user}`. Wrong password, unknown login ID and deactivated accounts all return the same `401 INVALID_CREDENTIALS`. |
| `GET /api/v1/auth/me` | Needs `Authorization: Bearer <access_token>` and returns the signed-in user. |
| `POST /api/v1/auth/refresh` | `{refresh_token}` returns a new token pair (same shape as login). The presented token stops working. Any failure is `401 UNAUTHENTICATED`. |
| `POST /api/v1/auth/logout` | Needs the access token. `{refresh_token}` revokes that token; `?all=true` revokes every session and bumps `token_version`, so all access tokens stop working too. Returns 204. |
| `POST /api/v1/auth/change-password` | Needs the access token. `{current_password, new_password}` checks the current password and the policy, refuses the same password, clears `must_change_password`, ends every other session and returns a new token pair for this device. Refusals are `422 VALIDATION_ERROR` with the field in `details` (not 401, so the app doesn't treat a typo as a lost session). |

**Temporary passwords:** while `must_change_password` is set, every endpoint except `/auth/me`, `/auth/change-password` and `/auth/logout` returns `403 PASSWORD_CHANGE_REQUIRED`. New routes must take the user from `ActiveUserDep` (`app/api/deps.py`); `CurrentUserDep` is only for those three. `tests/integration/test_change_password.py` fails if an authenticated route skips the check.

- The access token is a JWT signed with HS256 that lasts 15 minutes (`ACCESS_TOKEN_MINUTES`). Every request re-reads the user, including the role, from the database and rejects deactivated users and old `token_version`s.
- The refresh token is a random 256-bit string that lasts 30 days (`REFRESH_TOKEN_DAYS`). Only its SHA-256 hash is stored. Every refresh revokes the old row and links it to its replacement (`replaced_by_id`).
- **Reuse detection:** presenting an already-rotated refresh token again means it was copied, so the user is signed out everywhere (all refresh tokens revoked, `token_version` bumped, audit row `refresh_token_reuse`). A token revoked by logout just gets a 401. A lost refresh response that the app retries with the old token also counts as reuse; the app therefore never sends two refreshes with the same token.
- Errors use `401 UNAUTHENTICATED`, or `401 TOKEN_EXPIRED` for an expired access token, with `WWW-Authenticate: Bearer`.
- Set `JWT_SECRET` in `.env` (see `.env.example`). Without it, dev uses a random secret per process and logs a warning.

## Account lockout (MU-008, in MU-051)

Five wrong passwords in a row (at sign-in, or as the current password in change-password) lock the account for 15 minutes: `423 ACCOUNT_LOCKED` with `Retry-After`, even for the right password. Attempts during a lock are not counted and do not extend it. A successful sign-in resets the counter, and the lock expires by itself. Each lock writes an `account_locked` audit row. Unknown login IDs never lock, so they still look like any wrong password. A locked account does reveal that the login ID exists; MU-008 accepts that so a locked user is told why.

## Students and subjects API (MU-051)

| Endpoint | Who | Notes |
|---|---|---|
| `GET /api/v1/students` | everyone, scoped | Muallim: all students; parent: linked children; student: themself. `?q=` (part of the name, case ignored), `?status=current\|active\|paused\|left\|all` (Muallim default `current` hides archived; others default `all`), `?limit=1-100&offset=`. Returns `{items, total, limit, offset}`. |
| `POST /api/v1/students` | Muallim | `{full_name, enrolled_on, muallim_notes?}`; always starts `active`. No birth date, phone, email or photo (BR8). 201. |
| `GET /api/v1/students/{id}` | everyone, scoped | 404 when it doesn't exist or isn't yours to see (same message). |
| `PATCH /api/v1/students/{id}` | Muallim | Only the fields sent change. Archive: `{"status": "left", "left_on": "YYYY-MM-DD"}`; going back to `active`/`paused` clears `left_on`. There is no delete. |
| `GET /api/v1/subjects` | everyone | Active subjects in teaching order; the Muallim can add `?include_inactive=true`. |
| `POST /api/v1/subjects` | Muallim | `{name, kind?, sort_order?}`; names are unique ignoring case (409 `CONFLICT`). |
| `PATCH /api/v1/subjects/{id}` | Muallim | Rename, change kind, reorder (`sort_order`) or deactivate (`is_active: false`). No delete. |
| `GET /api/v1/quran/surahs` | everyone | The 114 surahs with Arabic and English names and ayah counts (6236 in total). |

- **Private notes:** `muallim_notes` (and `has_login`, timestamps) are only in the Muallim's view; parents and students get `id, full_name, enrolled_on, status, left_on`.
- **Writes are Muallim-only:** they use `MuallimDep` (403 `FORBIDDEN` for parents and students). `tests/integration/test_permission_matrix.py` discovers every write route and checks this automatically.
- **Scoped reads:** every route that reads a student must go through `services.students.get_accessible_student` or `list_students`.
- **Audit:** every write adds one audit row; edits record only the changed fields, before and after. Notes are recorded as `(set)`, never their text.
- Parents and students are linked through `parent_student_links` (MU-052 below).

## Family accounts API (MU-052)

| Endpoint | Notes |
|---|---|
| `GET/POST /api/v1/parents`, `GET/PATCH /api/v1/parents/{id}` | Parent accounts with their linked children. Create takes `full_name`, `login_id` (a username or a phone number) and optional `phone`. |
| `GET/POST /api/v1/students/{id}/parents`, `DELETE …/parents/{parent_id}` | Link (with `relationship`) and unlink. Unlinking ends the parent's access at once. |
| `POST /api/v1/students/{id}/login` | The student's own login, one per student. |
| `POST /api/v1/users/{id}/reset-password`, `PATCH /api/v1/users/{id}` `{is_active}` | Parent and student accounts only; the Muallim's own account is refused (422). Both end every session of that account. |

All are Muallim only.
- **Temporary passwords** are generated by the server (`core.passwords.generate_temporary_password`, for example `k7mp-x3qa-9fhd`, about 59 bits, no look-alike characters). They are returned once, in the create or reset response (`Cache-Control: no-store`). Only the hash is stored, never in audit rows or logs, and the user must replace it at first sign-in.
- **`/auth/me`** (and the `user` in token responses) adds `children` for parents and `student_id` for students.
- **Audit:** `create`, `update`, `reset_password`, `activate`, `deactivate` on users; `link` and `unlink` on the student. A parent's phone is recorded as `(set)`.

## Lesson progress API (MU-053)

- **Routes:**
  - `GET/POST /api/v1/students/{id}/progress`;
  - `GET/PATCH /api/v1/students/{id}/progress/{entry_id}`;
  - `POST …/{entry_id}/void`;
  - `GET …/progress/summary`;
  - `GET /api/v1/audit-logs` (Muallim).
- **Access:** writes and the audit trail are Muallim only. Reads are scoped through the student, and an entry is always fetched by its id **and** the student's id (PC3).
- **Portion:** at least one of:
  - an ayah range (`surah_from`, `ayah_from`, `surah_to`, `ayah_to`);
  - a mushaf page range (1–604);
  - `book_lesson`;
  - `portion_text`.

  `services.progress.check_portion` checks order and that ayahs fit their surah (from `quran_surahs`). Each problem is a 422 detail naming the field. `surah_to` defaults to `surah_from`.
- **Rules:**
  - the subject must be active;
  - the date may not be in the future (one day of slack for time zones);
  - archived students can't get new entries.
- **Voiding:** a reason is required. The entry stays in the table but disappears for parents and students, even with `include_voided`. It can't be edited or voided again, and there is no delete.
- **Audit:** `create`, `update` (before and after of the changed fields only) and `void` rows on `progress_entry`.
- **Privacy:** parents and students get no `recorded_by` or void fields.

## Attendance and Today API (MU-054)

- **Routes:**
  - `GET/PUT /api/v1/attendance?date=` (Muallim): the class for a day, and saving its marks;
  - `GET /api/v1/students/{id}/attendance?from=&to=` (scoped; defaults to this month): days and counts;
  - `POST /api/v1/progress/bulk` (Muallim): lessons for several students at once.
- **One session per day:** at most one record per student per date, enforced by a unique constraint. Saving again updates in place; nothing is deleted.
- **All or nothing:** `services.attendance.mark_day` checks every row before writing. The bulk lessons route reuses `services.progress.create_entry` per row and rolls back if any row fails. Errors name the row (`records.<n>.…`, `entries.<n>.…`).
- **Audit:** `create` and `update` rows on `attendance_record` (before and after of the changed fields). Saving identical marks writes no audit rows.

## Homework API (MU-055)

- **Routes:**
  - `GET/POST /api/v1/students/{id}/homework`;
  - `GET/PATCH /api/v1/students/{id}/homework/{homework_id}`;
  - `POST …/{homework_id}/void`;
  - `POST /api/v1/homework` (several students);
  - `GET /api/v1/homework/due` (Muallim).
- **Review rules** (`services.homework.update`):
  - `assigned` → `completed`, `incomplete` or `excused`; `reviewed_on` defaults to today;
  - a review can be corrected but never reopened (409);
  - excused homework has no rating.
- **All or nothing:** assigning to several students checks every student first; one problem assigns nothing.
- **Voiding and audit:** as for lessons (`create`, `update`, `void` rows on `homework`).

## Reports (MU-060)

- `GET /api/v1/students/{id}/report` and `GET /api/v1/reports/class` (Muallim only), both `?from=&to=` (default this month, at most a year).
- `services.reports.figures()` computes everything with grouped queries for one or many students at once, so the class report costs the same few queries as one student's.
- Rules: no voided records; homework by `due_on`, mistakes by `noticed_on` (corrected by `corrected_on`), revision by `scheduled_for` with rescheduled items counted as moved. `percent()` returns `None` for a zero denominator.

## Dashboard (MU-059)

- `GET /api/v1/dashboard` gives each role its Home screen in one request (`services.dashboard`, read-only).
- **Muallim:** class counts reuse the due lists and the day's register, so they agree with the Today, Homework and Revision screens. Recent work reads the audit log for teaching records only (no sign-ins or account changes).
- **Parent / student:** one child through `get_accessible_student` (PC5, S-series); the parent default is the first child by name. Only the public schemas are returned.

## Notifications (MU-058)

- **Created** by `services.notifications` from the progress, homework, mistakes, attendance and revision services, in the same transaction as the record (no commit of their own). See API-DESIGN §4 for the events.
- **Recipients** (`recipients()`): active linked parents and the student's own active login; none for archived students. Text comes from fixed templates (child, subject, portion, title, dates, status), never private notes.
- **Withdrawal:** voiding a lesson, homework or mistake deletes its notifications (`withdraw()`).
- **Routes:**
  - `GET /api/v1/notifications`;
  - `GET …/unread-count`;
  - `POST …/{id}/read`;
  - `POST …/read-all`.
  - These are self-service and exempt from the write-permission matrix. S4 is tested in `test_notifications.py`.

## Revision API (MU-057)

- **Routes:**
  - `GET/POST /api/v1/students/{id}/revisions` (`POST` takes `{items: […]}`, 1–31, all-or-nothing);
  - `GET/PATCH …/revisions/{revision_id}`;
  - `POST …/{revision_id}/reschedule`;
  - `GET /api/v1/revisions/due` (Muallim, across students).
- **Results** (`services.revision.result_problems`): done has `completed_on` and maybe a rating; missed only once its day has come; cancelled any time. A result never goes back to pending, and a rescheduled item keeps its result.
- **Reschedule:** the original stays (a pending one becomes missed or cancelled) and a new pending item with the same subject and portion is created, linked by `rescheduled_from_id`, in one transaction.
- **Audit:** `create`, `update` and `reschedule` rows on `revision`.

## Mistakes API (MU-056)

- **Routes:**
  - `GET/POST /api/v1/students/{id}/mistakes`;
  - `GET/PATCH …/mistakes/{mistake_id}`;
  - `POST …/{mistake_id}/corrections`;
  - `POST …/{mistake_id}/void`.
- **Status from checks** (`services.mistakes.status_after`):
  - The latest check by date decides (same day: the later entry): not corrected → `open`, improving → `improving`, corrected → `corrected` with `corrected_on`.
  - The check and the status are written in one transaction (V8).
  - Checks are never edited or deleted. A recurrence is a *not corrected* check after a correction.
- **Location:** optional; checked with `services.progress.check_portion(required=False)`.
- **Lesson link:** must be the same student's lesson, not voided.
- **Audit:** `create`, `update`, `check` and `void` rows on `mistake`.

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
  core/            config (env settings), errors (standard envelope), logging, request ID,
                   passwords (policy + bcrypt), tokens (JWT access + opaque refresh)
  db/              declarative base (naming convention), engine + session dependency
  api/v1/          routers under /api/v1 (health, auth, students, subjects + quran, parents, users, progress, audit, attendance, homework, mistakes, revision, notifications)
  api/deps.py      shared dependencies: DB session, settings, current user
  schemas/         Pydantic models (APIModel forbids unknown fields)
  services/        business logic (no FastAPI imports); audit helper
  models/          SQLAlchemy models (users, audit_logs, refresh_tokens, students, parent_student_links, subjects, quran_surahs)
  cli.py           server commands: create-muallim
alembic/           migrations: 0001 baseline, 0002 users + audit_logs, 0003 refresh_tokens, 0004 students + links, 0005 subjects + 114 surahs, 0006 progress_entries, 0007 attendance_records, 0008 homework, 0009 mistakes + corrections, 0010 revision_items, 0011 notifications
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

bcrypt is used from MU-004 (cost from `BCRYPT_ROUNDS`, default 12); PyJWT from MU-005 (HS256 only).

## Error format

Every non-2xx response:

```json
{"error": {"code": "NOT_FOUND", "message": "…", "details": [], "request_id": "…"}}
```

Stack traces, SQL, submitted values and configuration are never returned.
