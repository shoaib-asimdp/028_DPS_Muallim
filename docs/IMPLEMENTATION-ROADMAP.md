# Implementation Roadmap

Stories for each phase are listed in [product/RELEASE-PLAN.md](product/RELEASE-PLAN.md) and detailed in [product/USER-STORIES.md](product/USER-STORIES.md); work follows [development/DEVELOPMENT-WORKFLOW.md](development/DEVELOPMENT-WORKFLOW.md).

Each phase ends with a report (files changed, decisions, tests actually run with results, risks, remaining work) and **waits for approval** before the next phase.

## Phase 0 — Planning ✅ (this phase)
Repository inspection, architecture, database, API, permissions, navigation, design system, testing strategy. Docs only; no application code.

## Phase 1 — Foundations
**Backend**
- `git init` in `muallim/` (pending approval), root `.gitignore`, `.env.example`, README.
- Recreate venv on Python 3.12; `pyproject.toml`; swap python-jose → PyJWT, passlib → bcrypt; add pytest, httpx, ruff.
- `docker-compose.yml` with Postgres 16 on host port 5434 (dev + test DBs).
- App skeleton: config, DB session, naming convention, error envelope + handlers, request ID, `/health`.
- Alembic setup; migration 0001 for `users`, `refresh_tokens`, `audit_logs`; CLI `create-muallim`.
- Auth endpoints: login, refresh (rotation), logout, me, change-password; lockout; `must_change_password`.
- Dependencies `get_current_user`, `require_muallim`, `get_accessible_student` (stub until students exist).

**Mobile**
- Move routes to `src/app/`, rename app (`name`, `slug`, `scheme`), remove template screens.
- Install Jest (`jest-expo`), RNTL, TanStack Query, zod, expo-secure-store via `npx expo install`.
- Theme tokens + core UI components (Button, TextField, Screen, AppText, states).
- API client with error envelope + refresh; AuthProvider; login & change-password screens; role-based root guard with three placeholder home screens.

**Exit:** auth tests A1–A12, migrations test, navigation tests N1–N5 pass (actually executed).

## Phase 2 — Students, parents, subjects
- Migrations: `students`, `parent_student_links`, `subjects`, `quran_surahs` (+ seeds).
- Endpoints: students, parents, links, student login creation, password reset, subjects.
- Full `get_accessible_student`; permission matrix test harness; isolation tests PC4, S3.
- Mobile: Muallim Students tab (list/search/create/edit/archive), student detail shell, parents management, link/unlink; parent child switcher; student profile.

**Exit:** D1–D6, PC/S listing tests, matrix harness green.

## Phase 3 — Learning progress & attendance
- Migrations: `progress_entries`, `attendance_records`.
- Endpoints: progress CRUD/void, `/progress/bulk`, attendance per day (bulk upsert) and per student.
- Audit log writes for all Muallim mutations.
- Mobile: Muallim "Today" screen (attendance + sabaq/sabqi/manzil quick entry), progress list/detail/edit/void, attendance calendar; parent Progress & Attendance tabs; student Lessons & History.

**Exit:** progress/attendance validation + isolation tests; V1–V7, V9, V10.

## Phase 4 — Homework, mistakes, corrections, revision
- Migrations: `homework`, `mistakes`, `mistake_corrections`, `revision_items`.
- Endpoints for all four, cross-student "due" lists.
- Mobile: Muallim homework, mistakes + correction history, revision scheduling; parent homework & mistakes; student homework, mistakes, revision schedule.

**Exit:** D7–D12, V8, PC1–PC3 and S2 for all new resources.

## Phase 5 — Notifications, dashboards, reports
- Migration: `notifications`. Notification creation inside existing services.
- Endpoints: notifications, `/dashboard` (3 variants), student report, class report.
- Mobile: three dashboards, notification lists with unread badge, reports screens (simple bars/progress indicators, no heavy chart lib unless needed).

**Exit:** notification recipient tests (only linked parents/student), dashboard scoping tests, N8–N10.

## Phase 6 — Hardening & deployment
- Security pass: dependency audit (`pip-audit`, `npm audit`), headers, CORS, log redaction review, rate limits at Caddy.
- `Dockerfile`, `docker-compose.prod.yml` (api, db, caddy), migration step, nightly `pg_dump` backup + one tested restore.
- EAS: `eas.json` profiles, app icons/splash, `EXPO_PUBLIC_API_URL` per profile, internal test builds for Android & iOS.
- Privacy note for app stores; data export/delete procedure for a student on request.

**Exit:** production-like smoke test on VPS, restore test, device checklist on both platforms.

## Later / optional (only on request)
Expo push notifications · Urdu UI / RTL · dark theme · offline queue for the Today screen · parent acknowledgement of homework · PDF report export.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Git repo root is the **home directory** | Accidental commit of personal files/secrets | `git init` inside `muallim/` before any commit |
| Domain assumptions (Qur'an-focused fields, 1 session/day) may be wrong | Schema rework | Confirm open questions in PROJECT-OVERVIEW §5 before Phase 2/3 migrations |
| Expo SDK 58 APIs differ from common examples (protected routes, testing utils) | Rework on mobile | Verify against v58 docs before each mobile phase (per `mobile/AGENTS.md`) |
| Python 3.10 venv is end-of-life | No security fixes | Recreate on 3.12 in Phase 1 |
| passlib/bcrypt incompatibility, python-jose maintenance | Auth bugs / CVEs | Replace in Phase 1 |
| Authorization mistake leaks a child's data | Privacy breach | Single access dependency, 404 policy, route-discovering matrix tests |
| Single VPS loses data | History lost | Nightly off-site backups, tested restore |
| Poor connectivity in classroom | Muallim cannot record | Fast bulk "Today" endpoint now; offline queue as an optional later phase |
| Port 5432 already used locally | Dev DB connection confusion | Muallim dev DB on 5434 |
