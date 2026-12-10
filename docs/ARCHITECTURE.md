# Architecture

## 1. Current repository state (inspected 2026-12-09)

| Path | Found | Action |
|---|---|---|
| `mobile/` | Expo **SDK 58** app (React 19.3, RN 0.88.1, expo-router 58, TypeScript 6, `typedRoutes` on). Started from the "tabs" template; MU-003 moved routes to `mobile/src/app/`, removed the template screens, renamed the app to Muallim and added Jest + RNTL, ESLint, the design system, API client and SecureStore wrapper. | See [mobile/README.md](../mobile/README.md). |
| `mobile/AGENTS.md` | Expo agent rules: use `npx expo install`, verify APIs against versioned docs (v58), run lint + `tsc` before done. | Follow. |
| `backend/venv/` | Python **3.10.12** venv with fastapi 0.162, sqlalchemy 2.0.59, alembic 1.20, pydantic 2.14, pydantic-settings, psycopg 3.3, python-jose 3.5, passlib 1.9.6, bcrypt 5.1, uvicorn. **No** pytest, httpx. | Recreate with **Python 3.12** (3.10 reached end-of-life Oct 2026; 3.12 is installed on this machine). Replace python-jose and passlib (see §4.4). |
| `backend/app/` | Empty | Scaffold in Phase 1. |
| `database/` | Empty | Hold dev Docker Compose init scripts / seed SQL only; migrations live in `backend/alembic/`. |
| Git | The enclosing git repository is **`/home/asimkhan` (home directory)**, with no commits. `muallim/` is not its own repository. | **Recommend `git init` inside `muallim/`** before Phase 1 so the home directory is never committed accidentally. Needs owner approval. |
| Ports | Host port 5432 is already used by an unrelated local Postgres. | Muallim dev DB uses host port **5434**. |

## 2. High-level architecture

```
┌──────────────────────────┐        HTTPS (JSON, JWT bearer)      ┌────────────────────────┐
│  Mobile app (Expo / RN)  │  ─────────────────────────────────▶  │  Reverse proxy (Caddy) │
│  Muallim / Parent /      │                                      │  TLS, gzip             │
│  Student UIs             │                                      └───────────┬────────────┘
│  Tokens in SecureStore   │                                                  │
└──────────────────────────┘                                      ┌───────────▼────────────┐
                                                                  │  FastAPI (uvicorn)     │
                                                                  │  single container      │
                                                                  └───────────┬────────────┘
                                                                              │ SQLAlchemy 2 (sync, psycopg 3)
                                                                  ┌───────────▼────────────┐
                                                                  │  PostgreSQL 16         │
                                                                  │  volume + nightly dump │
                                                                  └────────────────────────┘
```

**Decisions**

| # | Decision | Why |
|---|---|---|
| A1 | **Modular monolith**: one FastAPI service, one Postgres DB | One teacher, tens of students. Anything more is overhead. |
| A2 | **Synchronous SQLAlchemy** (plain `def` endpoints, threadpool) | Simpler code and tests; load is tiny. Async adds complexity with no benefit here. |
| A3 | **No Redis / Celery** | Notifications are DB rows created in the same transaction. Rate limiting is a DB counter on the user row. Revisit only if push notifications need retries at scale. |
| A4 | **Single-tenant, single-Muallim** enforced at the **database** level (partial unique index on `users.role = 'muallim'`) | Makes "multiple Muallims" impossible, not just unimplemented. |
| A5 | **Resource-oriented API with central student-access check** instead of separate `/parent/...`, `/student/...` APIs | One permission function (`get_accessible_student`) guards every student-scoped read. Fewer endpoints, one place to test. |
| A6 | **Separate response schemas per audience** (`...Muallim` vs `...Public`) | Private fields (e.g. Muallim notes) are excluded by schema, not by remembering to filter. |
| A7 | **Append-only history** for learning records (void instead of delete + audit log) | Requirement: preserve historical progress. |
| A8 | **UUID primary keys** | No guessable/enumerable IDs in URLs. |
| A9 | Mobile server state via **TanStack Query**; forms validated with **zod** | Caching, retries, loading/error states without a hand-rolled store. Only two runtime dependencies added. |

## 3. Project folder structure (target)

```
muallim/
├── README.md                     # quick start (Phase 1)
├── .gitignore                    # venv, node_modules, .env, etc.
├── .env.example                  # documented variables, no real values
├── docker-compose.yml            # dev: postgres (host port 5434)
├── docker-compose.prod.yml       # prod: api + postgres + caddy
├── docs/                         # this documentation
├── database/
│   └── init/                     # optional dev init SQL (e.g. create test DB)
├── backend/
│   ├── pyproject.toml            # deps + pytest/ruff config
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   ├── app/
│   │   ├── main.py               # app factory, routers, exception handlers
│   │   ├── core/
│   │   │   ├── config.py         # pydantic-settings, reads env only
│   │   │   ├── security.py       # hashing, JWT encode/decode
│   │   │   ├── errors.py         # AppError types + handlers
│   │   │   └── logging.py
│   │   ├── db/
│   │   │   ├── base.py           # DeclarativeBase, naming convention
│   │   │   ├── session.py        # engine, SessionLocal, get_db
│   │   │   └── types.py          # shared column types/mixins
│   │   ├── models/               # SQLAlchemy models, one file per aggregate
│   │   ├── schemas/              # Pydantic request/response models
│   │   ├── api/
│   │   │   ├── deps.py           # get_current_user, require_muallim, get_accessible_student
│   │   │   └── v1/               # routers: auth, students, parents, subjects, progress,
│   │   │                         #   homework, mistakes, revisions, attendance,
│   │   │                         #   notifications, reports, dashboard
│   │   ├── services/             # business logic + audit + notification creation
│   │   └── cli.py                # create-muallim, reset-password (no public signup)
│   └── tests/
│       ├── conftest.py           # test DB, transactional fixtures, factories, clients per role
│       ├── unit/
│       ├── db/                   # constraint & relationship tests
│       └── api/                  # endpoint, auth, permission, isolation tests
└── mobile/
    ├── app.json / package.json / tsconfig.json / eslint.config.js / .env.example
    ├── src/
    │   ├── app/                  # Expo Router routes ONLY (see §5)
    │   ├── api/                  # typed fetch client, ApiError; endpoint functions and query keys later
    │   ├── components/ui/        # design-system components (§6.2)
    │   ├── config/               # EXPO_PUBLIC_* configuration, validated
    │   ├── i18n/                 # t() and English strings
    │   ├── navigation/           # root navigator with role guards, shared role layouts
    │   ├── services/             # device services: secureStorage (expo-secure-store)
    │   ├── session/              # session shape, roles, SessionProvider (filled in by MU-005)
    │   ├── theme/                # tokens: colors, spacing, radii, layout, typography
    │   ├── features/             # per-module hooks/components (students, homework, ...), from Phase 2
    │   └── utils/                # dates, formatting, validation schemas (zod), when first needed
    ├── tests/                    # Jest + React Native Testing Library (*.test.ts[x])
    └── eas.json                  # build profiles (MU-048)
```

## 4. Backend design

### 4.1 Layering

`router` (HTTP, auth deps, schemas) → `service` (rules, transactions, audit, notifications) → `models` (SQLAlchemy). Routers never contain business rules; services never import FastAPI. No separate repository layer — SQLAlchemy sessions are used directly in services (keeps code small).

### 4.2 Request lifecycle

1. Request ID assigned (header `X-Request-ID` echoed back).
2. `get_current_user` decodes the access token, loads the user, checks `is_active` and `token_version`.
3. Role dependency (`require_muallim`) or scope dependency (`get_accessible_student`) runs.
4. Pydantic validates body/query (`extra="forbid"`).
5. Service runs inside one DB transaction: writes record + audit row + notifications, then commits.
6. Response serialised through an audience-specific schema.

### 4.3 Environment configuration and secrets

**Environments**

| Environment | Backend | Database | Mobile build |
|---|---|---|---|
| `dev` | local uvicorn with reload | Docker Postgres `muallim_dev` on host port 5434 | Expo dev build / Expo Go, API on LAN IP |
| `test` | pytest (TestClient) | Docker Postgres `muallim_test` on 5434 | Jest (API mocked) |
| `staging` | Docker on VPS | Docker Postgres (not published) | EAS `preview` profile |
| `prod` | Docker on VPS behind Caddy | Docker Postgres (not published) | EAS `production` profile |

**Backend variables** (read by `pydantic-settings`; documented in `.env.example` with placeholder values only)

| Variable | Example / default | Required | Notes |
|---|---|---|---|
| `ENV` | `dev` | yes | `dev` \| `test` \| `staging` \| `prod` |
| `DATABASE_URL` | `postgresql+psycopg://muallim:<password>@localhost:5434/muallim_dev` | yes | |
| `TEST_DATABASE_URL` | `…/muallim_test` | tests | database name must end in `_test`; the suite refuses anything else |
| `JWT_SECRET` | — | yes | ≥ 32 random bytes; startup fails in `staging`/`prod` if missing or short. In `dev`/`test`, if unset, a random per-process secret is used and a warning is logged (MU-005) |
| `DB_CONNECT_TIMEOUT_SECONDS` | `5` | no | keeps health checks fast when the DB is down |
| `ACCESS_TOKEN_MINUTES` | `15` | no | added with MU-005; 1–60 |
| `REFRESH_TOKEN_DAYS` | `30` | no | added with MU-005; 1–90 |
| `BCRYPT_ROUNDS` | `12` | no | added with MU-004; 4–16; values below 12 are refused unless `ENV=test` (tests use 4 for speed) |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | `5` / `15` | no | added with MU-008 |
| `CORS_ORIGINS` | empty | no | mobile apps don't need CORS; only for a web build |
| `LOG_LEVEL` | `INFO` | no | |
| `ENABLE_DOCS` | `true` in dev, `false` in prod | no | Swagger UI / OpenAPI |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `POSTGRES_TEST_DB` | — | compose | used by the Postgres container; the init script creates the test DB |
| `DB_HOST_PORT` / `API_HOST_PORT` | `5434` / `8010` | compose | host ports, bound to `127.0.0.1` only |

**Mobile variables** (embedded in the app bundle, therefore **never secret**)

| Variable | Notes |
|---|---|
| `EXPO_PUBLIC_API_URL` | Base URL per EAS profile, e.g. `https://api.example.org/api/v1` |
| `EXPO_PUBLIC_ENV` | `dev` / `preview` / `production`, for display and diagnostics only |

**Rules:** `.env` is git-ignored and only `.env.example` is committed; production secrets live only on the server (file readable by the deploy user) and EAS secrets; secrets never appear in logs, error responses, the mobile bundle or test fixtures.

### 4.4 Library choices (resolved in MU-002)

| Installed | Problem | Replacement |
|---|---|---|
| `python-jose` | Slow maintenance, past CVEs, unneeded JOSE features | **PyJWT** (HS256 only) |
| `passlib` + `bcrypt 5` | passlib is unmaintained and has known incompatibilities with bcrypt ≥ 4.1 | Use **`bcrypt`** directly (cost 12). Reject passwords > 72 bytes in validation. |
| `httpx` (test client) | Starlette 1.10 deprecates `httpx` for `TestClient` | **`httpx2`** |
| — | Missing dev tools | `pytest`, `ruff`, `mypy` (strict) |

The local virtual environment is `backend/.venv` (Python 3.12). The older `backend/venv` (Python 3.10) is unused and git-ignored. Exact versions: `backend/pyproject.toml`.

### 4.5 Deployment

- `docker-compose.prod.yml` (MU-062): `api` (python:3.12-slim, non-root user, one Uvicorn process, because the sign-in limit per address is kept in memory), `db` (postgres:16, volume, **not** published, on an internal network without internet access), `migrate` (one-off `alembic upgrade head`; the API starts only after it succeeds), `caddy` (automatic HTTPS, 1 MB request limit, access log without query strings, the privacy policy page at `/privacy`, MU-063). Container logs rotate at 10 MB × 5. The guide is `docs/development/DEPLOYMENT.md`.
- Migrations run as an explicit one-off `alembic upgrade head` (the `migrate` service in production; `docker compose run --rm api alembic upgrade head` in development) before the new API version starts. The API image's default command starts Uvicorn only; it never applies migrations on startup, in any environment (dev included), so a schema change is always a deliberate step and several workers or replicas never race to migrate.
- Nightly `pg_dump` (systemd timer, `deploy/backup/backup.sh`), encrypted with GPG to the owner's public key and copied off the server with rclone. 7 days are kept on the server and 30 off-site. `deploy/backup/restore-check.sh` proves a restore into a throwaway database; run it once per phase.
- Mobile builds via **EAS Build** (`development`, `preview`, `production` profiles, MU-048). `app.config.ts` gives each profile its own app name and ID, and refuses preview or production builds without an `https` API address. `EXPO_PUBLIC_API_URL` comes from the EAS environment of the profile. Guide: `docs/development/MOBILE-BUILDS.md`.

## 5. Mobile navigation

Expo Router with one area per role. The root navigator (`src/navigation/RootNavigator.tsx`) wraps each area in `Stack.Protected` so **only the signed-in role's area is mounted**; any other role's URL (typed or deep-linked) falls back to the anchor route `index`, which redirects to the user's own home. Signed-out users only have `(auth)`. Verified against the SDK 58 protected-routes docs and covered by tests in MU-003. The server still enforces every permission; client guards are only UX.

**Each role has its own URL prefix** (`/muallim`, `/parent`, `/student`) instead of a pathless `(muallim)` group. With pathless groups, `(muallim)/index`, `(parent)/index` and `(student)/index` would all be `/`, and screens such as `(parent)/homework` and `(student)/homework` would share `/homework`, so URLs and deep links would be ambiguous. Only `(auth)` stays pathless (`/login`). `change-password.tsx` sits outside `(auth)` because `(auth)` is only mounted for signed-out users, while changing a password needs a signed-in one (MU-007).

MU-003 built the areas with placeholder homes and the guard driven by a session that is always signed out. MU-005 supplies the real session; MU-051 (covering MU-009) added each role's tab layout from `expo-router/js-tabs` (labels only, no icon set yet), with later stories' tabs as placeholders. The parent and student Profile is reached from a header button. Target tree:

```
src/app/
├── _layout.tsx                  # providers (Theme, Session; Query later) + RootNavigator (role guard)
├── index.tsx                    # redirects to /login or the role's home
├── +not-found.tsx
├── (auth)/
│   └── login.tsx                # signed-out users only
├── change-password.tsx          # /change-password: any signed-in user; the only screen while
│                                # must_change_password = true (MU-007)
├── muallim/                     # /muallim
│   ├── (tabs)/
│   │   ├── _layout.tsx          # Tabs: Home · Students · Today · Reports · More
│   │   ├── index.tsx            # Dashboard: today's attendance, homework due, open mistakes, revisions due
│   │   ├── students.tsx         # list + search + status filter
│   │   ├── today.tsx            # quick entry: attendance + sabaq/sabqi/manzil for the day
│   │   ├── reports.tsx
│   │   └── more.tsx             # subjects, parents, notifications, profile, sign out
│   ├── students/
│   │   ├── new.tsx
│   │   └── [studentId]/
│   │       ├── index.tsx        # overview (sub-tabs/segments below)
│   │       ├── edit.tsx
│   │       ├── progress/index.tsx, progress/new.tsx, progress/[entryId].tsx
│   │       ├── homework/index.tsx, homework/new.tsx, homework/[homeworkId].tsx
│   │       ├── mistakes/index.tsx, mistakes/new.tsx, mistakes/[mistakeId].tsx   # incl. correction history
│   │       ├── revisions/index.tsx, revisions/new.tsx
│   │       ├── attendance.tsx
│   │       ├── parents.tsx      # link/unlink parent accounts
│   │       └── report.tsx
│   ├── parents/index.tsx, parents/new.tsx, parents/[parentId].tsx
│   ├── subjects.tsx
│   └── notifications.tsx
├── parent/                      # /parent
│   ├── (tabs)/
│   │   ├── _layout.tsx          # Tabs: Home · Progress · Homework · Attendance · Alerts
│   │   ├── index.tsx            # Dashboard; child switcher if >1 child
│   │   ├── progress.tsx
│   │   ├── homework.tsx
│   │   ├── attendance.tsx
│   │   └── notifications.tsx
│   ├── mistakes.tsx             # mistakes + correction status (from Progress)
│   └── profile.tsx
└── student/                     # /student
    ├── (tabs)/
    │   ├── _layout.tsx          # Tabs: Home · Lessons · Homework · Mistakes · Revision
    │   ├── index.tsx            # Dashboard
    │   ├── lessons.tsx          # My lessons (today/recent sabaq)
    │   ├── homework.tsx
    │   ├── mistakes.tsx
    │   └── revision.tsx         # revision schedule
    ├── progress.tsx             # My progress (charts/summary)
    ├── history.tsx              # learning history timeline
    ├── notifications.tsx
    └── profile.tsx
```

Parent "selected child" is held by `SelectedChildProvider` (`src/features/children`, wrapping the parent area) and persisted as `<parent id>:<child id>` (non-secret), so the app reopens on the same child for that parent only. It is stored with the existing secure-storage wrapper so no extra storage library is needed. The server still checks access on every request.

## 6. Design system

Calm, readable, high-contrast; built for quick daily data entry by the Muallim and easy reading by parents and children.

### 6.1 Tokens (`src/theme/`)

| Token | Value |
|---|---|
| `color.primary` | `#2155D6` (royal blue, MU-074) — main buttons, active tabs, links, icon squares |
| `color.primaryMuted` | `#E4ECFD` — icon squares, soft fills |
| `color.accent` | `#B45309` (amber) — rare highlights |
| `color.bg` / `color.surface` | `#F3F6FB` (cool soft) / `#FFFFFF` |
| `color.text` / `color.textMuted` | `#0F172A` / `#526079` |
| `color.border` | `#E2E8F2` |
| `color.header` / `onHeader` | the page background / `text` — the header sits on the page |
| `color.hero` → `heroEnd` / `onHero`, `onHeroMuted` | `#1E3A8A` → `#2155D6` / `#FFFFFF`, `#DCE6FF` — the blue welcome card |
| `color.shadow` | `#1E3A8A` — the soft lift under cards (`raised(colors)`, 7% opacity, wide blur) |
| `color.success` | `#15803D` — present, completed, corrected |
| `color.warning` | `#B45309` — late, partial, improving |
| `color.danger` | `#B91C1C` — absent, overdue, open/major mistake |
| `color.info` | `#1D4ED8` — pending, scheduled |

**Design rules (MU-072, MU-074):** one brand colour, royal blue, on cool soft neutrals. Each home screen opens with a blue **welcome card** (`HomeHero`: who it's for, "Assalamu alaikum, <first name>", today's date); the student screen opens with the same card around the student's initials, name, status and enrolment. The Muallim's home has **quick actions** (Today's class, Students, Homework, Reports). Home tiles and recent work carry an icon in a **tinted square** (`IconSquare`, one blue tint; red when something is overdue, and the words say so too). Cards, tiles and grouped lists sit on a soft shadow with 16-point corners. Lists are grouped in one panel with hairline dividers (`ListGroup`, `ListGroupItem`). People show as initials in one of eight soft hues picked from their name (`Avatar`; each pair passes AA). A rare destructive action (archive) sits at the end as red words (`dangerGhost`). The dark palette has the same tokens (`#6EA8FE` blue on `#0B1220`). Every text/background pair used together meets WCAG AA in both themes (`tests/theme.test.ts`).

| `space` | 4-point scale: 4, 8, 12, 16, 24, 32, 48 |
| `radius` | 10 (inputs, buttons), 16 (cards), 999 (chips) |
| `font.size` | 12 caption · 14 body-sm · 16 body · 18 subtitle · 22 title · 28 display |
| `font.weight` | 400 regular · 600 semibold · 700 bold |

All text/background pairs must meet **WCAG AA (4.5:1)**; status is always shown with **text/icon + color**, never color alone. There are two palettes, light (`colors`) and dark (`darkColors`), with the same tokens (MU-067); `tests/theme.test.ts` checks the pairs in both.

### 6.2 Core components (`src/components/ui/`)

`Screen` (safe area + scroll + pull-to-refresh) · `AppText` (typography variants) · `Button` (primary/secondary/ghost/danger, loading state) · `TextField` (label, helper, error) · `Select` · `DateField` · `RatingInput` (1–5) · `Card` · `ListItem` · `StatusChip` · `EmptyState` · `ErrorState` (retry) · `LoadingState` (skeleton) · `ConfirmDialog` · `Toast` · `SectionHeader` · `StatTile` · `ArabicText` · `SurahPicker` · `PortionInput` (Qur'an range / page range / lesson number / text).

### 6.3 Rules

- Minimum touch target 44×44 pt; support system font scaling up to 200% without clipping.
- Every list screen has loading, empty, error and content states.
- Dates displayed as `1 Mar 2026` in the app's language (month names from the strings); stored and sent as ISO-8601 (`YYYY-MM-DD` for dates).
- Every destructive or "void" action requires confirmation and a reason.
- All user-facing strings go through one `t()` helper, in English (`en.ts`, the reference) or Urdu (`ur.ts`, MU-067). A test checks that both have the same keys and placeholders.
- **Arabic content:** whatever the UI language, but Arabic content (surah names, Arabic remarks, Arabic vocabulary) is rendered with an `ArabicText` component: right-to-left writing direction, right alignment, a bundled Arabic-script font with full diacritic (harakat) support, and larger line height (≥ 1.6×) so marks don't clip. Mixed English/Arabic remarks rely on the platform bidi algorithm. Implemented in MU-053: `ArabicText` (`src/components/ui`) with Noto Naskh Arabic (`@expo-google-fonts/noto-naskh-arabic`, OFL), loaded in the root layout before the splash screen hides; the paragraph direction follows the first letter.
- Accessibility labels on all icon-only buttons.

### 6.4 Themes and languages (MU-067)

- **Preferences:** `PreferencesProvider` (`src/settings/`) reads `{language, theme}` from AsyncStorage (`muallim.preferences`). The key isn't per account and holds no personal data. Nothing renders until it's read, so the splash screen covers the load. *Display and language* is in every account section.
- **Theme:**
  - `ThemeProvider` gives the scheme. Components use `useColors()` and `useThemedStyles(makeStyles)`, where `makeStyles = (colors) => StyleSheet.create(...)` is built once per scheme. They never import a palette directly.
  - The navigation theme, the status bar and the splash screen (`dark.backgroundColor`) follow the scheme. `userInterfaceStyle` is `automatic`.
- **Language:**
  - "Phone setting" means Urdu on a phone set to Urdu (`expo-localization`), and English otherwise.
  - Changing the language redraws the screens: the navigator is keyed by the language, so the app returns to its first screen.
  - Urdu text uses Noto Naskh Arabic with lines about 1.3× taller (`urduTextVariants`). Bold uses the bold face, not `fontWeight`.
- **Direction:**
  - Urdu is right to left; English is left to right, including on a phone set to Arabic.
  - The `expo-localization` plugin has `supportsRTL: true`. The provider calls `I18nManager.allowRTL`/`forceRTL` when the direction differs.
  - React Native applies the new direction at the next start, and the settings card says so. `expo-updates` isn't used just to reload.
  - Rows and margins mirror automatically. `ArabicText` keeps the content's own direction.
- **Not translated:** server messages, and anything people typed.

### 6.5 Icons (MU-071, MU-073)

- **One set, by meaning:** `Icon` (`src/components/ui/Icon.tsx`) maps names such as `lessons`, `homework`, `books` or `video` to a **Lucide** icon (MU-073, ISC licence), drawn with `react-native-svg` (in Expo Go), so every platform looks the same. The downloaded SVGs and the licence live in `assets/icons/lucide`; `icons.txt` maps app names to files and `scripts/build_ui_icons.py` generates `iconShapes.ts`. To add an icon: download its SVG from lucide.dev, add a line to `icons.txt`, run the script. A test checks every icon has its SVG. `@expo/vector-icons` and `expo-symbols` aren't used.
- **Where (sparingly, MU-072):** every tab has an icon above its label; rows that open something end in a chevron; empty and error states show one quiet icon. Buttons, rows, tiles and headings carry words only. The one exception is *Join class* (`Button icon="video"`), which people look for at a glance.
- **Rules:** icons are decorative and hidden from screen readers; the text beside them says the same, so button and row names don't change. They take theme colours (`useColors`). Arrows and chevrons are `directional` and mirror in right-to-left (Urdu) layout. While a button is busy its icon gives way to the spinner.

## 7. Validation and error-handling standards

### 7.1 Validation

| Layer | Responsibility |
|---|---|
| Mobile (zod) | Fast feedback: required fields, lengths, formats, date order. **Never trusted** by the server. |
| API (Pydantic v2) | Authoritative input validation. All models use `extra="forbid"`, stripped strings, explicit `max_length`, enum types, `ge/le` bounds. |
| Service | Cross-field / cross-record rules (e.g. ayah within surah's ayah count, parent link only to parent-role user, homework due date ≥ assigned date). |
| Database | Last line of defence: NOT NULL, FK, UNIQUE, CHECK, enum types (see DATABASE-DESIGN.md). |

Common limits: names ≤ 120 chars; titles ≤ 200; remarks/descriptions ≤ 2000; login ID 3–64 chars `[a-zA-Z0-9._+-]`; password 10–72 bytes; page size 1–100 (default 20).

### 7.2 Error response format (all non-2xx)

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [{ "field": "due_on", "issue": "must be on or after assigned_on" }],
    "request_id": "6f1c…"
  }
}
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Malformed request not covered by validation |
| 401 | `UNAUTHENTICATED` / `TOKEN_EXPIRED` / `INVALID_CREDENTIALS` | Missing/invalid/expired token; bad login |
| 403 | `FORBIDDEN` / `PASSWORD_CHANGE_REQUIRED` | Authenticated but role not allowed (e.g. parent calling a write endpoint) |
| 404 | `NOT_FOUND` | Resource missing **or outside the caller's scope** (no existence leak) |
| 409 | `CONFLICT` | Unique violation (duplicate login ID, duplicate attendance for date), invalid state transition |
| 422 | `VALIDATION_ERROR` | Pydantic / service validation failure, with `details` |
| 423 | `ACCOUNT_LOCKED` | Too many failed logins |
| 429 | `RATE_LIMITED` | Reserved (proxy-level limits) |
| 500 | `INTERNAL_ERROR` | Unexpected; generic message, full trace only in server logs |

Rules: never return stack traces, SQL, or secrets; DB `IntegrityError` is mapped to 409/422 with a safe message; logs never contain passwords, tokens or full request bodies with personal data.

### 7.3 Mobile error handling

- API client converts the error envelope to a typed `ApiError`.
- `401 TOKEN_EXPIRED` → one silent refresh, then retry once; refresh failure → sign out to login.
- `403 PASSWORD_CHANGE_REQUIRED` → route to change-password.
- `422` → map `details[].field` onto form fields.
- Other errors → `ErrorState` with retry, or toast for mutations. A root error boundary catches render crashes.

### 7.4 Working offline (MU-064)

- **Opening offline:** with stored tokens and no connection, the app opens as the last account (kept in SecureStore as `muallim.user`). It calls `/auth/me` again once NetInfo reports a connection; a rejected session signs out as before.
- **Phone copies:** the class list, subjects and surahs are copied to AsyncStorage when loaded (`withOfflineCopy`). They are used only when a request gets no answer, never when the server answers with an error.
- **Outbox:** Today saves that get no answer go to the outbox (`OutboxProvider`), stored in AsyncStorage per account.
  - Saves are sent in order on reconnecting, when the app comes to the front, when it opens, and with *Send now*.
  - Connection trouble, 401 and 5xx stop sending until next time. Any other refusal marks the save with the server's reason until it is discarded.
  - Lessons carry an id made on the phone, so a resend after a lost reply is recognised by the server, not recorded twice. Attendance is a per-day overwrite, so resending it is harmless.
- **What's kept on the phone:** AsyncStorage keys are `muallim.offline.<user id>.<name>`. They never hold tokens. Sign-out, the end of a session and signing in as another account remove them.

### 7.5 Push notifications (MU-065)

- **Server:** `notifications.notify` also calls `push.queue`. That looks up the recipients' phones (`push_devices`) and adds a message to the session's `info`.
  - A SQLAlchemy `after_commit` hook hands the queue to the sender. `after_rollback` drops it, so a failed save pushes nothing.
  - `ExpoPushSender` posts to Expo in a single background thread, 100 messages at a time, and deletes tokens Expo reports as `DeviceNotRegistered`.
  - Nothing is queued unless `PUSH_ENABLED` is set. Tests install a fake sender.
- **What a push carries:** the title "Muallim", the alert's short title as the body, and `{type, student_id}`. Never the details, remarks or notes.
- **App:** `PushProvider`, inside the auth and outbox providers.
  - It never asks on start-up: the Profile's *Turn on phone notifications* asks. When already allowed, it registers again quietly at each sign-in.
  - It removes the phone on sign-out through `onSignOut` in `AuthProvider`, before the server sign-out.
  - A tap opens the role's Alerts; a notification arriving while the app is open refreshes the notification queries.
  - It is not offered without an Expo project id, on the web, or to the Muallim.

### 7.6 Reports as PDF (MU-066)

- The PDF is made on the phone from the report already loaded. `reportSections` gives the figures to both the screen and `studentReportHtml`. `classReportHtml` makes the class table.
- Every text from people is HTML-escaped. The page is UTF-8 with `dir="auto"`, so names in Arabic script read right to left.
- `expo-print` writes the file to the app's cache, and `expo-sharing` opens the share sheet. If sharing isn't available, the PDF is printed. On the web, the browser's print dialog opens.
- There's no server endpoint: nothing new leaves the phone except where the person sends the file.

### 7.7 Quran reader (MU-068)

- **Text:** Tanzil's Uthmani text (version 1.1), unchanged.
  - It lives in `mobile/src/features/quran/data/uthmani.json`, with Tanzil's notice. `scripts/build_quran_data.py` builds it from Tanzil's download. `tests/quran.test.tsx` checks a SHA-256 of all 6,236 ayahs, so any change to the text fails.
  - Tanzil's terms: copies stay verbatim, the notice is kept, and the app names Tanzil and links to tanzil.net (the reader's footer).
  - The text is loaded the first time the reader opens. It's in the app, so it works offline.
- **Mushaf index:** `data/mushaf.ts` holds where each of the 604 Madani pages and 30 juz starts (Tanzil metadata, CC BY 3.0). `quran.ts` finds an ayah's page and juz by binary search.
- **Font:** Amiri Quran (OFL), loaded with the other fonts before the splash hides.
- **Reader** (`QuranReader`):
  - It shows one surah at a time, from two ayahs before the place it opens at; *Earlier ayahs* adds more.
  - Each page start is marked, and it can go to a surah, page or juz.
  - In pick mode, the first tap starts the portion and the second ends it, in either order; a third tap starts again. A single-ayah pick, for mistakes, is complete in one tap.
- **Forms:** *Choose in the Quran* (`QuranPickerButton`, a full-screen modal) appears in the lesson form, each Today lesson row, the mistake form (one ayah) and the revision form.
  - It fills the ayah fields, or the page fields when the portion is measured in pages. The typed fields remain.
  - It opens at the ayah already in the form; otherwise after the student's latest lesson in the subject (`/progress/summary`, fetched when opened); otherwise Al-Fatiha.
  - Today rows gained a "to surah" for portions that cross surahs. It's shown as a caption, and dropped when the ayahs are typed again.
- **Families:** lesson cards, and the Muallim's lesson screen, have *Open in the Quran*. It goes to `/quran`, a screen for anyone signed in, with the lesson highlighted.
- **No server change:** the lesson already stores surah, ayah and page ranges.

### 7.8 Online classes (MU-069)

- **What the app does:** keeps each student's own Zoom or Google Meet link and tells one student at a time that the class is open. It does not create meetings or host video: Zoom or Meet do that.
- **One student per meeting:** the server parses the link into a meeting key (`zoom:j:<id>`, `zoom:my:<name>`, `meet:<code>`), which is unique, so the same meeting can't be saved for two students even with a different passcode or query string.
- **Invitations:** *Send invitation* opens the class for 15–180 minutes and replaces an earlier one (one open invitation per student, enforced by a partial unique index).
  - The student and linked parents get a notification and push naming the student and Zoom or Meet. The link is never in it.
  - While open, `GET /meeting-invitations/open` gives them the link, and the home screen shows *Join class*. It refreshes every 30 seconds and at once when a push arrives.
  - *Join class* records the first join (the Muallim sees "Joined at") and opens the link with `Linking.openURL`, so Zoom or Meet opens if installed.
  - Ending, replacing or removing the link closes the invitation and withdraws its notifications. An expired invitation simply stops being returned.
- **Start class (MU-076):** *Start Zoom meeting* or *Start Google Meet meeting* is one tap. `useStartClass` reads the student's room, sends an invitation unless one is open, then opens the room's link. If the invitation fails, the meeting still opens and the Muallim is told. The Students list shows the meeting app's logo, which starts a 60-minute class, as a separate button beside the row (`ListRow` `trailing`; a button inside a button is invalid on the web). For this, the Muallim's student responses carry `meeting_provider` (one extra query per page, never the link). The student screen shows the student's fixed meeting from the link: *Meeting ID*, *Personal link* or *Meet code*.
- **Inside the app (MU-077):** `openMeeting` opens the link with `expo-web-browser` (`openBrowserAsync`, Android `createTask: false`), so the class runs in a browser panel over Muallim, with *Done* to return. It doesn't wait for the panel to close (on iOS that is the whole class). Zoom `/j/<id>` links become Zoom's join-from-browser page `/wc/join/<id>` (`inAppMeetingUrl`); Meet and Zoom personal links open as they are. If the panel can't open, `Linking.openURL` is the fallback. Google provides no way to embed Meet, and Zoom's Meeting SDK needs a custom build plus Zoom Marketplace credentials, so a truly embedded call would mean an embeddable service such as Jitsi.
- **Limit:** the app controls who is *shown* the link, not who can enter the meeting. Anyone the link is forwarded to can ask to join, so the link screen tells the Muallim to keep Zoom's waiting room on, or to admit only the student in Meet.
- **Later, if wanted:** creating meetings automatically through the Zoom or Google Calendar APIs needs the owner's Zoom or Google Workspace account and OAuth credentials.

### 7.8a WhatsApp (MU-075)

- **What:** the Muallim opens a WhatsApp chat with a parent from the app: from the parent screen, from a student's parent list, while a class invitation is open (*Tell <name> on WhatsApp*), and from a recorded lesson (*Send to <name> on WhatsApp*). Parents' numbers come from the existing `phone` field (Muallim only, BR8).
- **How:** `features/whatsapp`. `whatsappNumber()` turns the stored number into digits with a country code: `+…` and `00…` keep theirs, a local `0…` gets `LOCAL_CALLING_CODE` (92). It returns `null` for fewer than 8 or more than 15 digits, and then there is no button. The app opens `https://wa.me/<number>?text=<message>` with `Linking`, which starts the WhatsApp app (or WhatsApp Web), so no extra permission or `LSApplicationQueriesSchemes` entry is needed. Nothing is sent by the app: the Muallim checks and sends in WhatsApp. No backend change.
- **Privacy:** the class message tells families to open the Muallim app; the class link is never put in a message (it stays visible only in the app, only while invited, §7.8). Lesson messages carry what a parent already sees in the app.
- **Logos:** WhatsApp, Zoom and Google Meet logos are Simple Icons SVGs (CC0, licence in `assets/icons/brands`), built into `brandLogos.ts` by `scripts/build_ui_icons.py` and drawn by `BrandLogo` in each brand's colour (white on filled buttons). Zoom's logo is its wordmark, cropped to the letters. The names and logos are trademarks of their owners, used only to label their services.

### 7.9 Books (MU-070)

- **Adding:** the Muallim adds a book as a PDF from the phone (`expo-document-picker`, multipart upload) or as an `https://` link to a PDF, which the server downloads once. At most 30 MB and 2000 pages; the PDF must open in pdfium (not damaged or password protected).
- **Storage:** the PDF is kept in the database (`book_files`), so the encrypted database backups include it and nothing else needs backing up. Books are teaching material, not personal data: every signed-in user can read them.
- **Reading:** the server renders each page to a JPEG with pypdfium2 at the nearest of 480, 720, 1080 or 1440 pixels wide and caches it on disk (`BOOK_CACHE_DIR`, a temporary folder: it is rebuilt on demand). The app shows the pages as plain images in a list sized from `page_sizes`, so it works in Expo Go with no PDF viewer.
  - Page images are fetched with a per-book page token (HMAC with the signing key, six hours) in the address instead of the account token, so `<Image>` can load them. They may be cached by the phone (`private, immutable`); every JSON response stays `no-store`.
- **Lessons:** in *Pages* mode a lesson may name a book (`book_id`); its pages are checked against the book's page count, and without a book against the Quran's 604. *Choose in the book* opens the reader after the student's last lesson in that book; tap the first and last page. A subject with a book starts in that book's pages. Lesson cards show the book's title and *Open in the book*.
- **Archiving** hides a book from new lessons and the families' list; old lessons still open it.
- **Downloading links safely:** only `https://` without a user name; every address the host resolves to must be public (no private, local, link-local, shared or multicast addresses, IPv4-mapped included) and the connection goes to the checked address (with the certificate checked for the host name). At most three redirects, each checked the same way; 20 seconds and 30 MB at most.

## 8. Privacy and security requirements

| # | Requirement | Where designed |
|---|---|---|
| SEC1 | All endpoints except login/refresh/health require a valid access token | ROLE-PERMISSIONS §2 |
| SEC2 | Every permission enforced on the backend; mobile guards are UX only | ROLE-PERMISSIONS §3, §5 |
| SEC3 | Parent sees only linked children; student only self; outside scope returns 404 | ROLE-PERMISSIONS §3 |
| SEC4 | Only the Muallim writes official records; parents/students are read-only | ROLE-PERMISSIONS §4 |
| SEC5 | Passwords hashed with bcrypt (cost 12); 10–72 bytes; forced change of temporary passwords | ROLE-PERMISSIONS §1–2 |
| SEC6 | Short-lived access tokens, rotating hashed refresh tokens, reuse detection, revocation via `token_version` | ROLE-PERMISSIONS §2 |
| SEC7 | Brute-force lockout (5 attempts / 15 min) and identical errors for unknown user vs wrong password | ROLE-PERMISSIONS §2 |
| SEC8 | Tokens stored only in Expo SecureStore; never logged | §5, ROLE-PERMISSIONS §2 |
| SEC9 | HTTPS only in staging/prod; DB port never published | §4.5 |
| SEC10 | Secrets only in environment / EAS secrets; never in Git, bundle, logs or errors | §4.3 |
| SEC11 | Data minimisation (no DOB, email, photos, audio, video) | DATABASE-DESIGN §6 |
| SEC12 | Private Muallim notes and voided records never returned to parents/students | ROLE-PERMISSIONS §3 |
| SEC13 | Official records are never hard-deleted (except a family's deletion request, by CLI); all Muallim changes audited | DATABASE-DESIGN §5 |
| SEC14 | Input validated strictly (`extra="forbid"`, lengths, enums); SQL only through SQLAlchemy parameters | §7 |
| SEC15 | Error responses never leak stack traces, SQL or internal IDs of other students | §7.2 |
| SEC16 | Nightly encrypted off-site backups; tested restore | §4.5 |
| SEC17 | Student data export/deletion on request (CLI) | USER-STORIES MU-050 |
| SEC18 | Dependency audit before release (`pip-audit`, `npm audit`) | USER-STORIES MU-049; development/SECURITY-REVIEW.md |
| SEC19 | Public repository: no real student data in fixtures, seeds, screenshots | development/DEVELOPMENT-WORKFLOW §6 |
