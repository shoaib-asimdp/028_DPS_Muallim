# User Stories

Traceable list of all Muallim user stories. IDs are permanent and never reused. Status lives in [PRODUCT-BACKLOG.md](PRODUCT-BACKLOG.md); phase grouping in [RELEASE-PLAN.md](RELEASE-PLAN.md).

**Conventions used below**
- Test IDs such as `A1`, `D3`, `PC2`, `N4` refer to cases in [../development/TESTING-STRATEGY.md](../development/TESTING-STRATEGY.md).
- **Standard DoD** = the Definition of Done in [../development/DEVELOPMENT-WORKFLOW.md §9](../development/DEVELOPMENT-WORKFLOW.md#9-definition-of-done-every-story). Each story lists only its *additional* DoD items.
- "Scoped read" = Muallim: any student; Parent: linked children only; Student: self only; otherwise **404** ([../ROLE-PERMISSIONS.md](../ROLE-PERMISSIONS.md)).
- E2E tests are Maestro flows on a development build where an emulator/device is available; otherwise a manual device checklist, reported as manual.
- Enabler stories (technical groundwork) name the role that ultimately benefits.

## Epics

| Epic | Name | Stories |
|---|---|---|
| E0 | Project process & documentation | MU-001 |
| E1 | Platform foundation | MU-002, MU-003, MU-067, MU-071, MU-072 |
| E2 | Authentication & access | MU-004 – MU-009 |
| E3 | Student & account management | MU-010 – MU-019 |
| E4 | Learning progress | MU-020 – MU-022, MU-024, MU-026, MU-027, MU-064, MU-068, MU-070 |
| E5 | Attendance | MU-023, MU-025 |
| E6 | Homework | MU-028, MU-029, MU-034, MU-036 |
| E7 | Mistakes & corrections | MU-030, MU-031, MU-035, MU-037 |
| E8 | Revision | MU-032, MU-033, MU-038 |
| E9 | Notifications | MU-039, MU-040, MU-065 |
| E10 | Dashboards & reports | MU-041 – MU-045, MU-066 |
| E11 | Release & operations | MU-046 – MU-050 |
| E12 | Online classes | MU-069 |

---

# Phase 0 — Planning

### MU-001 — Development process and user story documentation
**Epic:** E0 · **Phase:** 0 · **Role:** Muallim (project owner) · **Priority:** Must

**Story:** As the Muallim (project owner), I want every piece of work to be traceable to a documented user story with a clear Git workflow, so that I can follow progress, review changes, and trust what is merged.

**Business value:** Predictable delivery, reviewable history, no surprise changes to a public repository.

**Acceptance criteria**
1. `docs/product/USER-STORIES.md`, `PRODUCT-BACKLOG.md`, `RELEASE-PLAN.md` exist and every story has a unique `MU-###` ID with all required fields.
2. `docs/development/DEVELOPMENT-WORKFLOW.md`, `COMMIT-CONVENTION.md`, `TESTING-STRATEGY.md` exist and describe branching, commits, testing gate and Definition of Done.
3. `develop` branch exists on GitHub; work happens on `feature/MU-###-…` branches.
4. Issue and PR templates exist in `.github/`.
5. Links between docs resolve (no broken relative links).

**Backend tasks:** None.
**Mobile tasks:** None.
**Database tasks:** None.
**Security considerations:** Repository is public — workflow documents the secrets and personal-data checklist.
**Unit tests:** Not applicable (documentation).
**Integration tests:** Relative-link check across `docs/` (script run, result reported).
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD; PR `MU-001` open into `develop`; Phase 1 issues created on GitHub.

---

# Phase 1 — Foundations

### MU-002 — Backend project foundation
**Epic:** E1 · **Phase:** 1 · **Role:** Muallim (enabler) · **Priority:** Must

**Story:** As the Muallim, I want a reliable, secure backend foundation, so that every later feature stores my students' records safely and consistently.

**Business value:** Avoids rework; establishes error handling, configuration and testing once.

**Acceptance criteria**
1. Backend runs on Python 3.12 with dependencies declared in `backend/pyproject.toml` (FastAPI, SQLAlchemy 2, Alembic, psycopg 3, pydantic-settings, PyJWT, bcrypt; dev: pytest, httpx, ruff, mypy). python-jose and passlib are not used.
2. `docker-compose.yml` starts PostgreSQL 16 on host port 5434 with `muallim_dev` and `muallim_test` databases.
3. Config is read only from environment; `.env.example` documents every variable with placeholders; startup fails in `prod` if `JWT_SECRET` is missing or < 32 bytes.
4. `GET /api/v1/health` returns `{status, db}`.
5. Every error response uses the standard envelope with `code`, `message`, `details`, `request_id`; unhandled errors return 500 without stack traces.
6. Alembic is configured with the naming convention; an empty baseline migration upgrades and downgrades.
7. `pytest` runs against `muallim_test` with per-test transaction rollback.

**Backend tasks:** app factory; `core/config.py`, `core/errors.py`, `core/logging.py`; request-ID middleware; `db/base.py`, `db/session.py`; Alembic init; test `conftest.py`; ruff + mypy config.
**Mobile tasks:** None.
**Database tasks:** Docker Compose service, init script creating the test DB, Alembic baseline.
**Security considerations:** No secrets committed; Swagger disabled in prod; CORS restricted by config; logs exclude bodies.
**Unit tests:** settings validation (missing/short secret in prod), error envelope builder.
**Integration tests:** `/health` with DB up; unknown route → 404 envelope; forced exception → 500 envelope without trace (V7); migration up/down.
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD; `pytest`, `ruff`, `mypy` executed and green; README quick-start for the backend.

### MU-003 — Mobile app foundation and design system
**Epic:** E1 · **Phase:** 1 · **Role:** Muallim, Parent, Student (enabler) · **Priority:** Must

**Story:** As any app user, I want a consistent, readable and accessible interface, so that the app is easy to use every day.

**Business value:** One set of components and tokens keeps every later screen consistent and quicker to build.

**Acceptance criteria**
1. Routes moved to `mobile/src/app/`; template screens removed; app name/slug/scheme set to Muallim.
2. Theme tokens (colors, spacing, typography, radii) from ARCHITECTURE §6 exist in `src/theme/`.
3. Core components exist: `Screen`, `AppText`, `Button`, `TextField`, `Card`, `StatusChip`, `EmptyState`, `ErrorState`, `LoadingState`.
4. Jest (`jest-expo`) and React Native Testing Library are installed via `npx expo install` and run.
5. A typed API client converts the error envelope into an `ApiError`.
6. `tsc --noEmit` and `expo lint` pass.

**Backend tasks:** None.
**Mobile tasks:** restructure, tokens, components, API client, `t()` string helper, test setup.
**Database tasks:** None.
**Security considerations:** Only `EXPO_PUBLIC_API_URL` in config; no secrets in the bundle.
**Unit tests:** each core component renders its variants; `Button` loading/disabled; API client error mapping.
**Integration tests:** Not applicable beyond component tests.
**E2E tests:** App launches on a development build (manual check if no emulator).
**Definition of Done:** Standard DoD; `jest`, `tsc`, `expo lint` executed and green.

### MU-004 — Muallim account bootstrap
**Epic:** E2 · **Phase:** 1 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want my single administrator account created securely during deployment, so that only I control the application.

**Business value:** Guarantees one owner; no public sign-up attack surface.

**Acceptance criteria**
1. `python -m app.cli create-muallim` prompts for name, login ID and password (password not echoed, not accepted as a CLI argument).
2. Running it a second time fails with a clear message; the database also rejects a second `muallim` user.
3. No HTTP endpoint can create a Muallim.
4. Password is stored as a bcrypt hash only.

**Backend tasks:** `users` model; CLI command; password hashing helpers.
**Mobile tasks:** None.
**Database tasks:** migration for `user_role` enum, `users` table, `uq_users_login_id_lower`, `uq_users_single_muallim`, `audit_logs`.
**Security considerations:** Password policy 10–72 bytes; hash never logged; audit row for creation.
**Unit tests:** hash/verify; password policy validation.
**Integration tests:** D1 (second Muallim rejected), D2 (case-insensitive login ID), CLI creates user and refuses second run.
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD; deployment doc explains the command.

### MU-005 — User login
**Epic:** E2 · **Phase:** 1 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a Muallim, parent or student, I want to sign in with my login ID and password, so that I can securely see the information meant for me.

**Business value:** Entry point for every role; protects student data.

**Acceptance criteria**
1. `POST /auth/login` returns access token (15 min), refresh token (30 days) and the user's role/profile.
2. Wrong password and unknown login ID return the same 401 `INVALID_CREDENTIALS`.
3. Inactive users cannot log in.
4. Every protected endpoint rejects missing, malformed, expired, wrongly-signed or `alg=none` tokens with 401.
5. `GET /auth/me` returns the current user.
6. Mobile login screen validates input, shows server errors, stores tokens only in SecureStore.

**Backend tasks:** JWT encode/decode (PyJWT, HS256); `get_current_user` dependency (checks active + token_version); login and me routes; `refresh_tokens` model.
**Mobile tasks:** `(auth)/login.tsx`; AuthProvider; SecureStore token storage; login form with zod.
**Database tasks:** migration for `refresh_tokens`.
**Security considerations:** generic error messages; role read from DB not token; tokens never logged; `last_login_at` updated; audit `login`.
**Unit tests:** token create/decode/expiry/type checks; login form validation.
**Integration tests:** A1, A2, A4, A5, A6, A8, A11.
**E2E tests:** Log in as each role on a device/emulator.
**Definition of Done:** Standard DoD.

### MU-006 — Session refresh and logout
**Epic:** E2 · **Phase:** 1 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a signed-in user, I want to stay signed in safely and be able to sign out, so that I don't have to log in repeatedly and my account is protected on a shared phone.

**Business value:** Convenience without long-lived access tokens.

**Acceptance criteria**
1. `POST /auth/refresh` rotates the refresh token; the old one stops working.
2. Reusing an already-rotated refresh token revokes all of that user's sessions.
3. `POST /auth/logout` revokes the presented token; `?all=true` signs out everywhere.
4. Mobile silently refreshes once on `TOKEN_EXPIRED` and retries; on failure it signs out to the login screen.
5. Logout clears SecureStore and the query cache.

**Backend tasks:** refresh rotation service, reuse detection, logout routes.
**Mobile tasks:** refresh interceptor in API client; logout action in profile/More.
**Database tasks:** None (table from MU-005).
**Security considerations:** refresh tokens stored hashed (SHA-256); `token_version` bump on reuse.
**Unit tests:** rotation logic; API client refresh-once behaviour (N6).
**Integration tests:** A7, A9; logout then refresh → 401.
**E2E tests:** Log in, log out, confirm protected screens are no longer reachable.
**Definition of Done:** Standard DoD.

### MU-007 — Change password and forced first-login change
**Epic:** E2 · **Phase:** 1 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a parent or student given a temporary password, I want to be required to set my own password on first login, so that only I know it.

**Business value:** Temporary passwords set by the Muallim are not left in use.

**Acceptance criteria**
1. Users with `must_change_password` get 403 `PASSWORD_CHANGE_REQUIRED` on every endpoint except `/auth/me`, `/auth/change-password`, `/auth/logout`.
2. `POST /auth/change-password` requires the current password, enforces policy, rejects reuse of the same password, clears the flag and bumps `token_version` (other sessions end).
3. Mobile routes such users to `change-password` before anything else.

**Backend tasks:** dependency enforcing the flag; change-password route.
**Mobile tasks:** `change-password.tsx` (top level, not in `(auth)`, which is for signed-out users only); guard in root layout.
**Database tasks:** None.
**Security considerations:** audit `password_change`; never echo passwords.
**Unit tests:** password policy; guard redirect logic.
**Integration tests:** A10; wrong current password → 401/422; other session invalidated.
**E2E tests:** First login with temporary password → forced change → home.
**Definition of Done:** Standard DoD.

### MU-008 — Account lockout after failed logins
**Epic:** E2 · **Phase:** 1 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As the Muallim, I want accounts to lock temporarily after repeated failed logins, so that nobody can guess a password to see a child's records.

**Business value:** Protects student data without extra infrastructure.

**Acceptance criteria**
1. After 5 consecutive failed attempts the account is locked for 15 minutes (423 `ACCOUNT_LOCKED`), even with the correct password.
2. A successful login resets the counter.
3. The lock expires automatically.

**Backend tasks:** counter/lock logic in login service.
**Mobile tasks:** show lockout message.
**Database tasks:** None (`failed_login_count`, `locked_until` from MU-004).
**Security considerations:** same timing path for unknown vs known users where practical; audit lock events.
**Unit tests:** lock/unlock time calculation.
**Integration tests:** A3; counter reset after success; lock expiry (time frozen in test).
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD.

### MU-009 — Role-based navigation
**Epic:** E2 · **Phase:** 1 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a user, I want the app to open the home screen and tabs for my role, so that I only see what is relevant to me.

**Business value:** Simple experience per role; prevents confusing or unauthorized screens.

**Acceptance criteria**
1. Signed-out users see only the login flow.
2. Muallim, parent and student each land on their own tab layout (labels per ARCHITECTURE §5) with placeholder home screens.
3. Deep links into another role's routes redirect to the user's own home.
4. Protected-route API verified against Expo Router SDK 58 docs before use.

**Backend tasks:** None.
**Mobile tasks:** tab layouts for the `muallim/`, `parent/` and `student/` areas; connect the `Stack.Protected` guard (built in MU-003, `src/navigation/RootNavigator.tsx`) to the real session from MU-005.
**Database tasks:** None.
**Security considerations:** UX guard only — server enforcement already covered by MU-005/MU-007.
**Unit tests:** guard selection logic per role.
**Integration tests:** N1, N2, N3, N4 using Expo Router testing utilities.
**E2E tests:** Log in as each role and verify tabs.
**Definition of Done:** Standard DoD.

---

# Phase 2 — Students, parents and subjects

### MU-010 — Create a student record
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to add a student with basic details, so that I can start recording their learning.

**Business value:** Every other feature depends on student records.

**Acceptance criteria**
1. `POST /students` (Muallim only) creates a student with full name, enrolment date and optional private notes; status `active`. No date of birth, phone, email or photo is collected (BR8).
2. Validation: name 1–120 chars, enrolment date required, unknown fields rejected.
3. A student can exist without a login.
4. Mobile "New student" form creates the student and opens their detail screen.
5. Creation is audited.

**Backend tasks:** `students` model, schemas (Muallim vs Public), service, route.
**Mobile tasks:** `muallim/students/new.tsx`; form with zod.
**Database tasks:** migration for `student_status` enum and `students` table.
**Security considerations:** `muallim_notes` only in Muallim schema; parent/student get 403 on create.
**Unit tests:** schema validation; form validation.
**Integration tests:** create as Muallim → 201; as parent/student → 403; V1–V3; audit row written (V10).
**E2E tests:** Muallim creates a student from the app.
**Definition of Done:** Standard DoD; permission matrix harness includes this route.

### MU-011 — View and search students (scoped list)
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As the Muallim, I want to see and search all my students, so that I can quickly open anyone's records.

**Business value:** Fast daily navigation.

**Acceptance criteria**
1. `GET /students` returns all students for Muallim (filter by status, search by name), linked children for a parent, only self for a student.
2. `GET /students/{id}` is a scoped read (404 outside scope).
3. Muallim Students tab lists students with search and status filter, with loading/empty/error states.
4. Introduces the shared `get_accessible_student` dependency used by all later student-scoped routes.

**Backend tasks:** list/detail routes; `get_accessible_student`; pagination.
**Mobile tasks:** `muallim/(tabs)/students.tsx`; `students/[studentId]/index.tsx` shell.
**Database tasks:** `ix_students_status`; trigram/ILIKE search (simple ILIKE is sufficient).
**Security considerations:** scope enforced server-side; 404 policy.
**Unit tests:** access function per role.
**Integration tests:** PC4, S3; parent/student detail of other student → 404 (PC2, S2 for this resource).
**E2E tests:** Muallim searches and opens a student.
**Definition of Done:** Standard DoD; route-discovering permission matrix test introduced.

### MU-012 — Edit and archive a student
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to update a student's details or archive a student who has left, so that my list stays current without losing their history.

**Business value:** Accurate records; history preserved.

**Acceptance criteria**
1. `PATCH /students/{id}` updates allowed fields; archiving requires `status=left` and `left_on`.
2. No endpoint deletes a student; DB rejects deleting a student with records (D6).
3. Archived students are hidden from the default list but viewable with a filter.
4. Changes are audited with before/after values.

**Backend tasks:** patch route, archive rules.
**Mobile tasks:** `students/[studentId]/edit.tsx`; archive with confirmation.
**Database tasks:** CHECK `status <> 'left' OR left_on IS NOT NULL`.
**Security considerations:** Muallim only.
**Unit tests:** archive validation.
**Integration tests:** D6; patch as parent → 403; audit before/after.
**E2E tests:** Edit name, archive, find via filter.
**Definition of Done:** Standard DoD.

### MU-013 — Create and manage parent accounts
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to create accounts for parents, so that they can follow their child's learning.

**Business value:** Parent engagement without self-registration.

**Acceptance criteria**
1. `POST /parents` creates a parent user with name, unique login ID, optional phone and temporary password (no email or address collected) (`must_change_password=true`).
2. `GET /parents`, `GET /parents/{id}`, `PATCH /parents/{id}` (name, contact, active flag) are Muallim only.
3. Duplicate login ID → 409.
4. Mobile: parents list, create, detail/edit screens.

**Backend tasks:** parent service and routes.
**Mobile tasks:** `muallim/parents/*`.
**Database tasks:** None (users table).
**Security considerations:** temporary password shown once to the Muallim, never stored in plain text; audit.
**Unit tests:** login ID format validation.
**Integration tests:** create, duplicate (409), parent/student → 403 (P2).
**E2E tests:** Muallim creates a parent; parent logs in and is forced to change password.
**Definition of Done:** Standard DoD.

### MU-014 — Link parents to students
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to link a parent to one or more of their children, so that each parent sees only their own children.

**Business value:** Core of the parent-child privacy rule.

**Acceptance criteria**
1. `POST /students/{id}/parents` links a user with role `parent` with a relationship; linking a non-parent user → 422; duplicate → 409.
2. A child may have several parents; a parent may have several children (D4, D5).
3. `DELETE /students/{id}/parents/{parent_id}` unlinks; access ends immediately (PC6).
4. Mobile: `students/[studentId]/parents.tsx` to link/unlink.

**Backend tasks:** link service; validation of target role.
**Mobile tasks:** link screen with parent picker.
**Database tasks:** migration for `guardian_relation` enum and `parent_student_links`.
**Security considerations:** link/unlink audited; Muallim only.
**Unit tests:** role validation.
**Integration tests:** D4, D5, PC6; non-parent link → 422.
**E2E tests:** Link a parent; parent sees the child.
**Definition of Done:** Standard DoD.

### MU-015 — Create a student login
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Should

**Story:** As the Muallim, I want to give older students their own login, so that they can check their lessons and homework.

**Business value:** Student ownership of learning.

**Acceptance criteria**
1. `POST /students/{id}/login` creates a `student` user and links it to the student record; a student can have only one login (D3).
2. Also possible at creation time via `create_login` in MU-010's request.
3. Temporary password with forced change.

**Backend tasks:** service + route.
**Mobile tasks:** "Create login" action on student detail.
**Database tasks:** unique `students.user_id` (from MU-010 migration).
**Security considerations:** audit; Muallim only.
**Unit tests:** validation.
**Integration tests:** D3; second login → 409; student can then read own record (S1).
**E2E tests:** Create login, student logs in.
**Definition of Done:** Standard DoD.

### MU-016 — Reset password and deactivate accounts
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to reset a forgotten password or deactivate an account, so that I can help families and remove access when needed.

**Business value:** Support without developer involvement; access control.

**Acceptance criteria**
1. `POST /users/{id}/reset-password` (parent/student users only) sets a temporary password, sets `must_change_password`, bumps `token_version`.
2. Deactivating (`is_active=false`) blocks login and invalidates existing tokens (A8, A9).
3. Muallim's own account cannot be reset or deactivated via these endpoints.

**Backend tasks:** routes and service.
**Mobile tasks:** actions on parent detail and student detail.
**Database tasks:** None.
**Security considerations:** audit; confirmation dialog in app.
**Unit tests:** target-role guard.
**Integration tests:** A8, A9; reset Muallim → 403/422.
**E2E tests:** Reset a parent's password; old session is signed out.
**Definition of Done:** Standard DoD.

### MU-017 — Manage subjects
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to maintain the list of subjects I teach, so that I can categorise lessons, homework and mistakes.

**Business value:** Structured, comparable progress data.

**Acceptance criteria**
1. Default subjects seeded (Noorani Qaida, Nazra, Hifz, Tajweed, Duas, Arabic Language); 114 Qur'an surahs seeded as reference data and served by `GET /quran/surahs`.
2. Muallim can add, rename, reorder and deactivate subjects (no delete); names unique case-insensitively.
3. All roles can list active subjects.

**Backend tasks:** subjects routes; surah reference lookup helper.
**Mobile tasks:** `muallim/subjects.tsx`.
**Database tasks:** migrations for `subject_kind`, `subjects`, `quran_surahs` + seed (D13).
**Security considerations:** writes Muallim only.
**Unit tests:** surah seed data integrity (114 rows, ayah totals 6236).
**Integration tests:** duplicate name → 409; parent create → 403.
**E2E tests:** Add a custom subject.
**Definition of Done:** Standard DoD.

### MU-018 — Parent sees linked children and switches child
**Epic:** E3 · **Phase:** 2 · **Role:** Parent · **Priority:** Must

**Story:** As a parent, I want to see my linked children and switch between them, so that I can follow each child's learning separately.

**Business value:** Supports families with several students.

**Acceptance criteria**
1. `/auth/me` for a parent includes linked children (id, name, status).
2. Parent home shows a child switcher when there is more than one child; selection persists across app restarts.
3. A parent with no linked children sees a clear empty state.

**Backend tasks:** extend `/auth/me`.
**Mobile tasks:** child switcher in parent layout; persisted selection.
**Database tasks:** None.
**Security considerations:** selection is a UI preference; server re-checks access on every request.
**Unit tests:** switcher component (N10).
**Integration tests:** `/auth/me` returns only linked children.
**E2E tests:** Parent with two children switches between them.
**Definition of Done:** Standard DoD.

### MU-019 — Student sees own profile
**Epic:** E3 · **Phase:** 2 · **Role:** Student · **Priority:** Should

**Story:** As a student, I want to see my profile, so that I know my details and can change my password or sign out.

**Business value:** Basic self-service.

**Acceptance criteria**
1. `student/profile.tsx` shows name, enrolment date and subjects; no private notes.
2. Links to change password and sign out.

**Backend tasks:** none beyond scoped `GET /students/{id}`.
**Mobile tasks:** profile screen.
**Database tasks:** None.
**Security considerations:** Public schema only (PC7/S5 for students).
**Unit tests:** screen render states.
**Integration tests:** S1, S5 for student detail.
**E2E tests:** Student opens profile.
**Definition of Done:** Standard DoD.

---

# Phase 3 — Learning progress and attendance

### MU-020 — Record lesson progress
**Epic:** E4 · **Phase:** 3 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to record each student's lesson (sabaq, sabqi, manzil) with the portion covered, a rating and remarks, so that I have an accurate record of their learning.

**Business value:** The core official learning record.

**Acceptance criteria**
1. `POST /students/{id}/progress` stores subject, date, lesson type, portion (surah/ayah range, mushaf page range, textbook lesson number for Qaida/Arabic, and/or text), outcome, optional rating 1–5, remarks.
2. Portion validation: at least one portion field; ranges ordered; ayah within the surah's ayah count; pages 1–604.
3. Scoped reads: `GET /students/{id}/progress` (filters: date range, subject, lesson type) and detail.
4. Mobile form with surah picker and portion input; Arabic surah names and Arabic remarks render right-to-left (`ArabicText`); list and detail screens.

**Backend tasks:** model, schemas, portion validator, routes.
**Mobile tasks:** `students/[studentId]/progress/*`.
**Database tasks:** migration for `lesson_type`, `lesson_outcome`, `progress_entries` + indexes + CHECKs (D7, D10, D11).
**Security considerations:** writes Muallim only; record lookups by `id AND student_id` (PC3).
**Unit tests:** portion validator edge cases (V4).
**Integration tests:** D7, D11, V4, PC1–PC3, S1–S2 for progress.
**E2E tests:** Record a sabaq and see it in the list.
**Definition of Done:** Standard DoD.

### MU-021 — Today quick entry
**Epic:** E4 · **Phase:** 3 · **Role:** Muallim · **Priority:** Should

**Story:** As the Muallim, I want one screen to record today's lessons for several students, so that daily entry takes minutes, not a screen per student.

**Business value:** Makes daily use practical in class.

**Acceptance criteria**
1. `POST /progress/bulk` saves several entries in one transaction (all-or-nothing, V9-style).
2. "Today" tab lists active students with attendance status and quick lesson entry.
3. Validation errors identify the student/row that failed.

**Backend tasks:** bulk route reusing the progress service.
**Mobile tasks:** `muallim/(tabs)/today.tsx`.
**Database tasks:** None.
**Security considerations:** Muallim only; each row's student validated.
**Unit tests:** row error mapping.
**Integration tests:** bulk success; one invalid row → nothing saved.
**E2E tests:** Record lessons for three students in one go.
**Definition of Done:** Standard DoD.

### MU-022 — Edit or void a progress entry with history
**Epic:** E4 · **Phase:** 3 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to correct or void a wrong entry while keeping a history of the change, so that records stay accurate and trustworthy.

**Business value:** Accuracy plus preserved history.

**Acceptance criteria**
1. `PATCH` edits an entry; audit stores before/after of changed fields.
2. `POST …/void` requires a reason; voided entries stay in the DB, hidden from parents/students, visible to Muallim with `include_voided`.
3. No delete endpoint.
4. Muallim can view the audit history of an entry.

**Backend tasks:** patch/void routes; audit helper; `GET /audit-logs`.
**Mobile tasks:** edit and void actions with confirmation and reason.
**Database tasks:** CHECK on void columns (D10).
**Security considerations:** Muallim only; audit insert-only.
**Unit tests:** audit diff builder.
**Integration tests:** V10; voided hidden from parent (PC7) and student (S5).
**E2E tests:** Void an entry with a reason.
**Definition of Done:** Standard DoD.

### MU-023 — Mark daily attendance
**Epic:** E5 · **Phase:** 3 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to mark attendance for all students for a day, so that I and parents know who attended.

**Business value:** Attendance accountability.

**Acceptance criteria**
1. `GET /attendance?date=` lists all active students with their status (or unmarked).
2. `PUT /attendance?date=` bulk upserts statuses (present/absent/late/excused) idempotently; one record per student per day (D9).
3. `GET /students/{id}/attendance` is a scoped read with summary counts.
4. Mobile: attendance on the Today screen and per-student calendar.

**Backend tasks:** model, routes, upsert service.
**Mobile tasks:** attendance UI.
**Database tasks:** migration for `attendance_status`, `attendance_records` + unique.
**Security considerations:** Muallim writes only.
**Unit tests:** summary calculation.
**Integration tests:** D9, V9, PC/S isolation for attendance.
**E2E tests:** Mark the class present/absent.
**Definition of Done:** Standard DoD.

### MU-024 — Parent views child's learning progress
**Epic:** E4 · **Phase:** 3 · **Role:** Parent · **Priority:** Must

**Story:** As a parent, I want to see my child's recorded lessons and ratings, so that I can support their learning at home.

**Business value:** Parent engagement, the main reason parents use the app.

**Acceptance criteria**
1. Parent Progress tab lists entries for the selected child, newest first, filterable by subject.
2. Voided entries and private fields never shown.

**Backend tasks:** none beyond scoped progress reads.
**Mobile tasks:** `parent/(tabs)/progress.tsx`.
**Database tasks:** None.
**Security considerations:** scoped reads; Public schema.
**Unit tests:** list states (N8).
**Integration tests:** PC1, PC2, PC7 for progress.
**E2E tests:** Parent views child progress.
**Definition of Done:** Standard DoD.

### MU-025 — Parent views child's attendance
**Epic:** E5 · **Phase:** 3 · **Role:** Parent · **Priority:** Must

**Story:** As a parent, I want to see my child's attendance, so that I know they are attending regularly.

**Business value:** Transparency on attendance.

**Acceptance criteria**
1. Attendance tab shows a month view and counts (present/absent/late/excused, percentage).

**Backend tasks:** none beyond MU-023 reads.
**Mobile tasks:** `parent/(tabs)/attendance.tsx`.
**Database tasks:** None.
**Security considerations:** scoped reads.
**Unit tests:** month view rendering.
**Integration tests:** PC1/PC2 for attendance.
**E2E tests:** Parent opens attendance.
**Definition of Done:** Standard DoD.

### MU-026 — Student views my lessons and progress
**Epic:** E4 · **Phase:** 3 · **Role:** Student · **Priority:** Must

**Story:** As a student, I want to see today's and recent Qur'an and Arabic lessons and how I'm progressing, so that I know what to practise.

**Business value:** Student motivation and self-study.

**Acceptance criteria**
1. Lessons tab shows latest sabaq/sabqi/manzil with remarks.
2. Progress screen shows simple per-subject progress (latest portion, average rating over 30 days).

**Backend tasks:** none beyond scoped reads (summary may reuse MU-044 logic later; simple query now).
**Mobile tasks:** `student/(tabs)/lessons.tsx`, `student/progress.tsx`.
**Database tasks:** None.
**Security considerations:** S1, S2, S5.
**Unit tests:** screen states.
**Integration tests:** S1, S2 for progress.
**E2E tests:** Student views lessons.
**Definition of Done:** Standard DoD.

### MU-027 — Student learning history
**Epic:** E4 · **Phase:** 3 · **Role:** Student · **Priority:** Should

**Story:** As a student, I want a timeline of everything I've learned, so that I can see how far I've come.

**Business value:** Motivation; record of achievement.

**Acceptance criteria**
1. History screen shows paginated entries grouped by month, with infinite scroll.

**Backend tasks:** pagination already provided.
**Mobile tasks:** `student/history.tsx`.
**Database tasks:** None.
**Security considerations:** scoped reads.
**Unit tests:** grouping by month.
**Integration tests:** pagination limits (V5).
**E2E tests:** Scroll history.
**Definition of Done:** Standard DoD.

---

# Phase 4 — Homework, mistakes and revision

### MU-028 — Assign homework
**Epic:** E6 · **Phase:** 4 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to assign homework with a due date, so that students know what to practise at home.

**Business value:** Structured practice between classes.

**Acceptance criteria**
1. `POST /students/{id}/homework` with title, instructions, optional subject, assigned and due dates (due ≥ assigned).
2. Scoped list/detail; edit and void as Muallim.
3. `GET /homework/due` lists due/overdue homework across students.

**Backend tasks:** model, routes, due query.
**Mobile tasks:** `students/[studentId]/homework/*`.
**Database tasks:** migration for `homework_status`, `homework` + CHECKs + partial index (D8).
**Security considerations:** Muallim writes; PC3 for homework.
**Unit tests:** date validation.
**Integration tests:** D8, PC1–PC3, S1–S2 for homework.
**E2E tests:** Assign homework.
**Definition of Done:** Standard DoD.

### MU-029 — Review homework
**Epic:** E6 · **Phase:** 4 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to mark homework as completed, incomplete or excused with a rating and remarks, so that progress on home practice is recorded.

**Business value:** Accountability for home practice.

**Acceptance criteria**
1. Review sets status, `reviewed_on`, optional rating and remarks; CHECK requires `reviewed_on` for non-`assigned` statuses.
2. Changes audited.

**Backend tasks:** review via PATCH with transition rules.
**Mobile tasks:** review form.
**Database tasks:** None.
**Security considerations:** Muallim only.
**Unit tests:** transition rules.
**Integration tests:** invalid transition → 409/422; audit.
**E2E tests:** Review homework.
**Definition of Done:** Standard DoD.

### MU-030 — Record a mistake
**Epic:** E7 · **Phase:** 4 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to record a student's mistake with its category, severity and location, so that we can work on correcting it.

**Business value:** Targeted teaching.

**Acceptance criteria**
1. `POST /students/{id}/mistakes` with category (Qur'an: tajweed, makharij, harakat, memorization, fluency; Arabic: grammar, vocabulary, writing; other), severity, portion/location, description, noticed date, optional linked progress entry (same student).
2. Scoped list (filters: status, category, severity) and detail; edit and void as Muallim.

**Backend tasks:** model, routes; validation that linked progress entry belongs to the same student.
**Mobile tasks:** `students/[studentId]/mistakes/*`.
**Database tasks:** migration for mistake enums, `mistakes` + indexes + CHECK (D12).
**Security considerations:** cross-student link rejected.
**Unit tests:** validation.
**Integration tests:** D12; progress entry of another student → 422; isolation tests.
**E2E tests:** Record a mistake.
**Definition of Done:** Standard DoD.

### MU-031 — Record correction checks (correction history)
**Epic:** E7 · **Phase:** 4 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to record each time I re-check a mistake, so that there is a history showing whether it has been corrected or keeps recurring.

**Business value:** Evidence of improvement over time.

**Acceptance criteria**
1. `POST …/mistakes/{id}/corrections` appends a check (date, result, remarks); corrections cannot be edited or deleted.
2. Mistake status and `corrected_on` update in the same transaction (V8); a recurrence after `corrected` sets status back to `open`.
3. Mistake detail shows the full correction history.

**Backend tasks:** corrections service.
**Mobile tasks:** correction history and "add check" on mistake detail.
**Database tasks:** migration for `correction_result`, `mistake_corrections`.
**Security considerations:** Muallim only.
**Unit tests:** status derivation from result.
**Integration tests:** V8; rollback on failure.
**E2E tests:** Mark a mistake corrected.
**Definition of Done:** Standard DoD.

### MU-032 — Schedule revision
**Epic:** E8 · **Phase:** 4 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to schedule revision portions for a student, so that memorised lessons are not forgotten.

**Business value:** Retention of memorised portions.

**Acceptance criteria**
1. `POST /students/{id}/revisions` creates one or many items with portion and date.
2. `GET /revisions/due` lists pending items for a date across students.
3. Scoped list for parents/students.

**Backend tasks:** model, routes.
**Mobile tasks:** `students/[studentId]/revisions/*`.
**Database tasks:** migration for `revision_status`, `revision_items` + indexes.
**Security considerations:** Muallim writes.
**Unit tests:** portion validation reuse.
**Integration tests:** isolation tests for revisions.
**E2E tests:** Schedule a week of revision.
**Definition of Done:** Standard DoD.

### MU-033 — Record revision result
**Epic:** E8 · **Phase:** 4 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want to mark revision as done, missed or cancelled with a rating, so that I can see how well portions are retained.

**Business value:** Measures retention.

**Acceptance criteria**
1. PATCH sets status, `completed_on` (required for done), rating and remarks.
2. Rescheduling creates a new item; the old one remains as missed/cancelled.

**Backend tasks:** transition rules.
**Mobile tasks:** result form; reschedule action.
**Database tasks:** CHECK for `completed_on`.
**Security considerations:** Muallim only.
**Unit tests:** transitions.
**Integration tests:** CHECK violation; reschedule keeps history.
**E2E tests:** Mark revision done.
**Definition of Done:** Standard DoD.

### MU-034 — Parent views homework
**Epic:** E6 · **Phase:** 4 · **Role:** Parent · **Priority:** Must

**Story:** As a parent, I want to see my child's homework and its status, so that I can make sure it gets done.

**Business value:** Home support.

**Acceptance criteria**
1. Homework tab lists pending (due/overdue highlighted) and reviewed homework for the selected child.

**Backend tasks:** none.
**Mobile tasks:** `parent/(tabs)/homework.tsx`.
**Database tasks:** None.
**Security considerations:** scoped reads.
**Unit tests:** overdue highlighting.
**Integration tests:** PC1/PC2 for homework.
**E2E tests:** Parent views homework.
**Definition of Done:** Standard DoD.

### MU-035 — Parent views mistakes and correction status
**Epic:** E7 · **Phase:** 4 · **Role:** Parent · **Priority:** Must

**Story:** As a parent, I want to see my child's mistakes and whether they've been corrected, so that I can help practise the right things.

**Business value:** Focused home practice.

**Acceptance criteria**
1. Mistakes screen lists open/improving/corrected mistakes with correction history.

**Backend tasks:** none.
**Mobile tasks:** `parent/mistakes.tsx`.
**Database tasks:** None.
**Security considerations:** scoped reads; voided hidden.
**Unit tests:** status chips.
**Integration tests:** PC1/PC2/PC7 for mistakes.
**E2E tests:** Parent views mistakes.
**Definition of Done:** Standard DoD.

### MU-036 — Student views my homework
**Epic:** E6 · **Phase:** 4 · **Role:** Student · **Priority:** Must

**Story:** As a student, I want to see my homework and due dates, so that I don't miss any.

**Business value:** Self-management.

**Acceptance criteria**
1. Homework tab lists pending and past homework with status and remarks.

**Backend tasks:** none.
**Mobile tasks:** `student/(tabs)/homework.tsx`.
**Database tasks:** None.
**Security considerations:** S1/S2.
**Unit tests:** screen states.
**Integration tests:** S1/S2 for homework.
**E2E tests:** Student views homework.
**Definition of Done:** Standard DoD.

### MU-037 — Student views my mistakes
**Epic:** E7 · **Phase:** 4 · **Role:** Student · **Priority:** Must

**Story:** As a student, I want to see my mistakes and their correction status, so that I know what to fix.

**Business value:** Self-correction.

**Acceptance criteria**
1. Mistakes tab lists my mistakes with location, description and status.

**Backend tasks:** none.
**Mobile tasks:** `student/(tabs)/mistakes.tsx`.
**Database tasks:** None.
**Security considerations:** S1/S2/S5.
**Unit tests:** screen states.
**Integration tests:** S1/S2 for mistakes.
**E2E tests:** Student views mistakes.
**Definition of Done:** Standard DoD.

### MU-038 — Student views revision schedule
**Epic:** E8 · **Phase:** 4 · **Role:** Student · **Priority:** Must

**Story:** As a student, I want to see my upcoming revision, so that I can prepare.

**Business value:** Better retention.

**Acceptance criteria**
1. Revision tab shows upcoming items by date and recent results.

**Backend tasks:** none.
**Mobile tasks:** `student/(tabs)/revision.tsx`.
**Database tasks:** None.
**Security considerations:** S1/S2.
**Unit tests:** grouping by date.
**Integration tests:** S1/S2 for revisions.
**E2E tests:** Student views revision.
**Definition of Done:** Standard DoD.

---

# Phase 5 — Notifications, dashboards and reports

### MU-039 — Generate in-app notifications
**Epic:** E9 · **Phase:** 5 · **Role:** Parent, Student · **Priority:** Must

**Story:** As a parent or student, I want to be notified when new lessons, homework, mistakes, corrections or absences are recorded, so that I stay informed without checking every screen.

**Business value:** Timely engagement.

**Acceptance criteria**
1. Events in API-DESIGN §4 create notifications in the same transaction as the record.
2. Only linked parents and the student's own login receive them; archived students generate none.
3. Notification text contains no private notes.

**Backend tasks:** notification service called from existing services.
**Mobile tasks:** None (see MU-040).
**Database tasks:** migration for `notification_type`, `notifications` + indexes.
**Security considerations:** recipient selection tested.
**Unit tests:** recipient selection; message templates.
**Integration tests:** unlinked parent receives nothing; rollback removes notification.
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD.

### MU-040 — View notifications
**Epic:** E9 · **Phase:** 5 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a user, I want a list of my notifications with an unread badge, so that I can catch up quickly.

**Business value:** Awareness.

**Acceptance criteria**
1. `GET /notifications`, unread count, mark one read, mark all read; only own notifications (S4).
2. Tab badge shows unread count; tapping opens the related record.

**Backend tasks:** routes.
**Mobile tasks:** notifications screens per role, badge.
**Database tasks:** None.
**Security considerations:** S4.
**Unit tests:** badge rendering.
**Integration tests:** S4; read-all only affects own.
**E2E tests:** Parent opens a notification.
**Definition of Done:** Standard DoD.

### MU-041 — Muallim dashboard
**Epic:** E10 · **Phase:** 5 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want a dashboard of today's work, so that I know at a glance who needs attention.

**Business value:** Daily planning.

**Acceptance criteria**
1. Shows active students, today's attendance, homework due/overdue, open major mistakes, revisions due today, recent activity.

**Backend tasks:** `/dashboard` Muallim variant (aggregate queries).
**Mobile tasks:** `muallim/(tabs)/index.tsx`.
**Database tasks:** None (indexes exist).
**Security considerations:** Muallim only variant.
**Unit tests:** stat tiles.
**Integration tests:** counts correct against fixtures.
**E2E tests:** Dashboard loads.
**Definition of Done:** Standard DoD.

### MU-042 — Parent dashboard
**Epic:** E10 · **Phase:** 5 · **Role:** Parent · **Priority:** Must

**Story:** As a parent, I want a summary of my child's latest lessons, pending homework, open mistakes and attendance, so that I get the full picture in one screen.

**Business value:** Quick weekly check-in.

**Acceptance criteria**
1. `/dashboard?student_id=` for a linked child (404 otherwise, PC5); default to first child.

**Backend tasks:** parent variant.
**Mobile tasks:** `parent/(tabs)/index.tsx`.
**Database tasks:** None.
**Security considerations:** PC5.
**Unit tests:** screen states.
**Integration tests:** PC5.
**E2E tests:** Parent dashboard loads per child.
**Definition of Done:** Standard DoD.

### MU-043 — Student dashboard
**Epic:** E10 · **Phase:** 5 · **Role:** Student · **Priority:** Must

**Story:** As a student, I want a home screen with my next homework, today's lesson and upcoming revision, so that I know what to do next.

**Business value:** Focus for the student.

**Acceptance criteria**
1. `/dashboard` student variant shows own data only.

**Backend tasks:** student variant.
**Mobile tasks:** `student/(tabs)/index.tsx`.
**Database tasks:** None.
**Security considerations:** S-series.
**Unit tests:** screen states.
**Integration tests:** student cannot pass another `student_id`.
**E2E tests:** Student dashboard loads.
**Definition of Done:** Standard DoD.

### MU-044 — Student progress report
**Epic:** E10 · **Phase:** 5 · **Role:** Muallim, Parent, Student · **Priority:** Should

**Story:** As the Muallim, I want a report of a student's progress over a period, so that I can discuss it with parents.

**Business value:** Evidence-based parent conversations.

**Acceptance criteria**
1. `GET /students/{id}/report?from=&to=` returns lessons by type/subject, average ratings, homework completion %, mistakes opened/corrected, attendance %, revision completion %.
2. Scoped: parents/students see the same figures for their own scope.

**Backend tasks:** report queries.
**Mobile tasks:** `students/[studentId]/report.tsx`; parent/student report views.
**Database tasks:** None.
**Security considerations:** scoped; no private fields.
**Unit tests:** percentage calculations (including zero-denominator).
**Integration tests:** figures match fixtures; PC2/S2.
**E2E tests:** View a monthly report.
**Definition of Done:** Standard DoD.

### MU-045 — Class report
**Epic:** E10 · **Phase:** 5 · **Role:** Muallim · **Priority:** Could

**Story:** As the Muallim, I want a summary table of all students for a period, so that I can compare progress and spot who is falling behind.

**Business value:** Whole-class overview.

**Acceptance criteria**
1. `GET /reports/class?from=&to=` per-student summary; Muallim only.

**Backend tasks:** query.
**Mobile tasks:** `muallim/(tabs)/reports.tsx`.
**Database tasks:** None.
**Security considerations:** P3.
**Unit tests:** table rendering.
**Integration tests:** P3; figures correct.
**E2E tests:** View class report.
**Definition of Done:** Standard DoD.

---

# Phase 6 — Release and operations

### MU-046 — Production deployment on a VPS
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want the app's server running securely online, so that families can use it from anywhere.

**Business value:** The app becomes usable in real life.

**Acceptance criteria**
1. `Dockerfile` (non-root, python:3.12-slim) and `docker-compose.prod.yml` (api, db not published, Caddy with HTTPS).
2. Migrations run before the API starts.
3. Deployment guide in `docs/` covering secrets, first run and `create-muallim`.

**Backend tasks:** Dockerfile, compose, health check.
**Mobile tasks:** None.
**Database tasks:** production DB volume.
**Security considerations:** firewall (80/443/SSH only), secrets via env file on server, Swagger off.
**Unit tests:** Not applicable.
**Integration tests:** container build and smoke test (`/health`, login) on a staging host.
**E2E tests:** App against staging server.
**Definition of Done:** Standard DoD.

### MU-047 — Automated backups and restore
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want nightly backups that can be restored, so that years of student history are never lost.

**Business value:** Data safety.

**Acceptance criteria**
1. Nightly `pg_dump` copied off the server, kept 30 days.
2. Restore procedure documented and tested once.

**Backend tasks:** backup script, cron.
**Mobile tasks:** None.
**Database tasks:** restore test.
**Security considerations:** backups encrypted at destination.
**Unit tests:** Not applicable.
**Integration tests:** restore into a fresh DB and run smoke queries.
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD.

### MU-048 — Android and iOS builds with EAS
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a user, I want to install the app on my Android or iOS phone, so that I can use it daily.

**Business value:** Distribution.

**Acceptance criteria**
1. `eas.json` with development, preview and production profiles; API URL per profile.
2. App icon, splash, name, bundle identifiers set.
3. Internal test builds produced for both platforms.

**Backend tasks:** None.
**Mobile tasks:** EAS configuration and assets.
**Database tasks:** None.
**Security considerations:** signing credentials managed by EAS, never committed.
**Unit tests:** Not applicable.
**Integration tests:** Not applicable.
**E2E tests:** Install preview build on one Android and one iOS device; run the critical flows.
**Definition of Done:** Standard DoD.

### MU-049 — Security review and dependency audit
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want the app reviewed for security issues before launch, so that families can trust it with their children's data.

**Business value:** Trust and privacy.

**Acceptance criteria**
1. `pip-audit` and `npm audit` run; high/critical issues fixed or documented.
2. Review of auth, permission matrix coverage, logging redaction, CORS, headers.
3. Findings and fixes documented.

**Backend tasks:** fixes as found.
**Mobile tasks:** fixes as found.
**Database tasks:** None.
**Security considerations:** this story.
**Unit tests:** as required by fixes.
**Integration tests:** full regression suite.
**E2E tests:** Critical flows.
**Definition of Done:** Standard DoD.

### MU-050 — Student data export and deletion on request
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim, Parent · **Priority:** Should

**Story:** As a parent, I want the Muallim to be able to export or delete my child's data on request, so that our privacy is respected.

**Business value:** Privacy compliance and trust.

**Acceptance criteria**
1. Muallim-only CLI command exports one student's records as JSON.
2. Documented deletion procedure (CLI, with confirmation) that removes a student's records and accounts and writes an audit entry without personal data.

**Backend tasks:** CLI export/delete commands.
**Mobile tasks:** None.
**Database tasks:** ordered deletion respecting FKs.
**Security considerations:** CLI only, not an HTTP endpoint; confirmation required.
**Unit tests:** export serializer.
**Integration tests:** export contains only that student's data; delete leaves other students intact.
**E2E tests:** Not applicable.
**Definition of Done:** Standard DoD.

## Combined stories

From MU-051 on, related stories can be delivered together as one larger, end-to-end story with one branch and one pull request. Each combined story lists the stories it covers. Their acceptance criteria, security rules and tests still apply, and each one is marked Done when the combined pull request merges.

### MU-051 — Muallim manages students (combines MU-008, MU-009, MU-010, MU-011, MU-012, MU-017)
**Epic:** E2 + E3 · **Phase:** 1–2 · **Role:** Muallim (read access for parents and students) · **Priority:** Must

**Story:** As the Muallim, I want to open the app to my own tabs, add my students, find them quickly, keep their details up to date, archive those who leave, and maintain the subjects I teach, so that I am ready to record their learning. Accounts lock after repeated wrong passwords so nobody can guess their way in.

**Business value:** This is the first feature the Muallim uses every day. Every later feature (lessons, attendance, homework, reports) needs student records and subjects.

**Acceptance criteria**
1. **Lockout (MU-008):** 5 consecutive failed logins lock the account for 15 minutes (`423 ACCOUNT_LOCKED`, even with the correct password). A successful login resets the counter, the lock expires by itself, and lock events are audited. Wrong current passwords in change-password count too.
2. **Role tabs (MU-009):** each role lands on its own tab layout (labels per ARCHITECTURE §5). Muallim: Home · Students · Today · Reports · More. Parent: Home · Progress · Homework · Attendance · Alerts. Student: Home · Lessons · Homework · Mistakes · Revision. Screens of later stories are placeholders. Account actions (change password, sign out) move to More (Muallim) or Profile (parent, student). Deep links into another role's area still redirect home (N1–N4).
3. **Create (MU-010):** `POST /students` (Muallim only) with full name, enrolment date and optional private notes; status `active`; no date of birth, phone, email or photo (BR8). Mobile "New student" form opens the new student's screen. Audited.
4. **List and search (MU-011):** `GET /students` is scoped (Muallim: all; parent: linked children; student: self), with name search, status filter and pagination. `GET /students/{id}` returns 404 outside scope. `get_accessible_student` is introduced for all later student routes. The Students tab lists, searches and filters, with loading, empty and error states.
5. **Edit and archive (MU-012):** `PATCH /students/{id}` (Muallim only) edits details; archiving needs `status=left` and `left_on`. No delete endpoint, and the database blocks deleting a student with linked records. Archived students are hidden by default and shown with a filter. Changes are audited with before and after values.
6. **Subjects (MU-017):** the six default subjects and all 114 surahs are seeded (`GET /quran/surahs`). The Muallim adds, renames, reorders and deactivates subjects (no delete; names unique ignoring case). Every role lists active subjects. Mobile Subjects screen under More.
7. Private notes (`muallim_notes`) are returned only to the Muallim.

**Backend tasks:** lockout in the login and change-password services; `students`, `parent_student_links` (table only; link routes are MU-014), `subjects`, `quran_surahs` models and migrations with seed data; `require_muallim` and `get_accessible_student`; student, subject and surah routes; Muallim and public schemas.
**Mobile tasks:** TanStack Query (ARCHITECTURE A9) with the cache cleared on sign-out; tab layouts for the three roles; More and Profile screens; Students tab, new, detail, edit and archive screens; Subjects screen.
**Database tasks:** migrations `0004` (enums `student_status` and `guardian_relation`; `students`; `parent_student_links`) and `0005` (`subject_kind`; `subjects`; `quran_surahs` with seed data).
**Security considerations:** writes are Muallim only (403 for parents and students); out-of-scope reads return 404; `muallim_notes` is never in parent or student responses; every write is audited; lockout is audited.
**Unit tests:** lockout timing; student and subject schema validation; surah data integrity (114 rows, 6236 ayahs); form validation; tab and guard logic.
**Integration tests:** A3 and lock expiry; V1–V3; V10; D6; D13; PC4 and PC7; S2 and S3; write routes as parent or student → 403 (route-discovering matrix); duplicate subject → 409; audit before and after.
**E2E tests:** Muallim signs in, adds a student, finds them by search, edits and archives them, and adds a subject (component tests through the real router; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-052 — Muallim manages family accounts (combines MU-013, MU-014, MU-015, MU-016, MU-018, MU-019)
**Epic:** E3 · **Phase:** 2 · **Role:** Muallim (parents and students use the result) · **Priority:** Must

**Story:** As the Muallim, I want to create accounts for parents and older students, link each parent to their own children, and reset or switch off an account when needed, so that every family can sign in and see only their own child's learning. Parents with several children switch between them; students see their own profile.

**Business value:** Completes Phase 2. Without accounts and links, parents and students cannot use the app at all, and the parent-child privacy rule has nothing to enforce.

**Acceptance criteria**
1. **Parents (MU-013):** `POST /parents` (Muallim only) creates a parent with full name, unique login ID (letters, digits, `. _ + -`, 3–64; a phone number works) and optional phone. The server generates a temporary password, returns it **once** in the response and stores only its hash; `must_change_password=true`. `GET /parents` (search, active filter, paging), `GET /parents/{id}` (with linked children), `PATCH /parents/{id}` (name, phone). Duplicate login ID (ignoring case) → 409. Mobile: Parents screen under More with list, create (shows the temporary password once), detail and edit.
2. **Links (MU-014):** `POST /students/{id}/parents` `{parent_id, relation}` links a parent; non-parent or inactive target → 422; duplicate → 409. Several parents per child and several children per parent (D4, D5). `DELETE /students/{id}/parents/{parent_id}` unlinks and access ends immediately (PC6). `GET /students/{id}/parents` lists links (Muallim). Mobile: the student screen shows parents with link (parent picker) and unlink.
3. **Student login (MU-015):** `POST /students/{id}/login` `{login_id}` creates a `student` user linked to the record, with a generated temporary password shown once; one login per student (D3, second → 409); not for archived students. Mobile: "Create login" on the student screen. (Creating the login in the same request as the student is left out: two steps keep each screen simple.)
4. **Reset and deactivate (MU-016):** `POST /users/{id}/reset-password` (parent or student users only) generates a new temporary password, sets `must_change_password`, bumps `token_version` and revokes refresh tokens, so existing sessions end. `PATCH /users/{id}` `{is_active}` deactivates or reactivates; an inactive account cannot sign in and its sessions end (A8, A9). The Muallim's own account is refused (422). Mobile: actions with confirmation on the parent screen and the student screen.
5. **Parent's children (MU-018):** `/auth/me` for a parent includes linked children (id, full name, status). Parent home shows the selected child, with a switcher when there is more than one; the selection survives restarts (non-secret preference); no children → clear empty state. The server re-checks access on every request.
6. **Student profile (MU-019):** the student Profile shows name, login ID, enrolment date and status from the scoped student record, never private notes; change password and sign out. Subjects appear once lesson progress records them (MU-020).
7. Every write is audited; temporary passwords never appear in audit rows, logs or later responses.

**Backend tasks:** temporary-password generator meeting the password policy; parent service and routes; link service and routes; student-login route; user reset/activate routes with session revocation; `/auth/me` children for parents.
**Mobile tasks:** Parents list, new, detail and edit screens; one-time temporary password panel; student screen parents section with parent picker; create login; reset and deactivate actions; parent home child switcher with persisted choice; student Profile details.
**Database tasks:** none: `users.phone` (parents only), `is_active`, `token_version` and `parent_student_links` already exist.
**Security considerations:** Muallim only for every write (403 matrix); targets checked by role (the Muallim account is never reset or deactivated here); temporary password returned only in the create/reset response; deactivation and reset end sessions immediately; unlink removes access immediately; audit without secrets.
**Unit tests:** temporary password meets the policy and is random; login ID validation; switcher and selection persistence.
**Integration tests:** P2 for parent routes; D3, D4, D5; PC6; A8, A9; reset revokes sessions; reset or deactivate the Muallim → 422; non-parent link → 422; duplicates → 409; `/auth/me` children only linked; audit rows carry no password.
**E2E tests:** Muallim creates a parent and links them to a child; the parent signs in with the temporary password, is forced to change it, and sees the child; Muallim creates a student login; resets a password and the old session ends (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-053 — Lesson progress (combines MU-020, MU-022, MU-024, MU-026, MU-027)
**Epic:** E4 · **Phase:** 3 · **Role:** Muallim (parents and students read) · **Priority:** Must

**Story:** As the Muallim, I want to record each student's sabaq, sabqi and manzil with the portion covered, a rating and remarks, and to correct or void a wrong entry while keeping its history, so that the learning record is accurate. Parents see their child's lessons, and students see their latest lessons, their progress per subject and the history of everything they have learned.

**Business value:** This is the core learning record and the main reason parents and students open the app.

**Acceptance criteria**
1. **Record (MU-020):** `POST /students/{id}/progress` (Muallim only) stores subject (active), date, lesson type (`sabaq`, `sabqi`, `manzil`, `general`), portion, outcome (`completed`, `partial`, `repeat`), optional rating 1–5 and remarks (≤ 2000). Portion: an ayah range (surah and ayah, ordered, ayah within the surah's count), a mushaf page range (1–604, ordered), a textbook lesson number, and/or text; at least one is required (V4, D11).
2. **Read (MU-020):** `GET /students/{id}/progress` (scoped; filters: date range, subject, lesson type; paged, newest first) and `GET /students/{id}/progress/{entry_id}`, always looked up by entry **and** student (PC3). `GET /students/{id}/progress/summary`: per subject, the latest entry and the average rating and count over the last 30 days.
3. **Edit and void (MU-022):** `PATCH` edits (audited, before and after of changed fields; a voided entry cannot be edited). `POST …/void` needs a reason. Voided entries stay in the database, are hidden from parents and students (PC7, S5), and are shown to the Muallim with `include_voided=true`. No delete. `GET /audit-logs?entity_type=&entity_id=` (Muallim only) shows an entry's history.
4. **Muallim app:** lessons on the student screen (latest entries, Record lesson, All lessons); full list with subject filter and a "show voided" switch; record and edit form with subject, lesson type, portion input (surah picker with Arabic names, ayah range, page range, book lesson, text), outcome, rating and remarks; entry screen with edit, void with reason, and history.
5. **Parent (MU-024):** the Progress tab lists the selected child's entries, newest first, filterable by subject; voided entries and private fields never appear.
6. **Student (MU-026, MU-027):** the Lessons tab shows per-subject progress (latest portion, 30-day average rating) and the latest lessons with remarks. History groups all entries by month with infinite scroll.
7. **Arabic:** surah names and Arabic remarks render through `ArabicText` (right-to-left, bundled Arabic font with full diacritics, line height ≥ 1.6×).
8. Notifications for new entries come with MU-039.

**Backend tasks:** `lesson_type` and `lesson_outcome` enums, `progress_entries` model and migration; portion validator; progress service and routes; summary; audit-log read route.
**Mobile tasks:** `ArabicText` and Arabic font; `SurahPicker`, `PortionInput`, `RatingInput`; progress hooks; Muallim progress list, new, entry and edit screens; parent Progress tab; student Lessons tab and History screen.
**Database tasks:** migration `0006` with CHECKs D7 (rating 1–5), D10 (void columns together), D11 (at least one portion field), page range 1–604 and ordered, positive ayah and lesson numbers; indexes (`student_id`, `entry_date` DESC) and (`student_id`, `subject_id`, `entry_date` DESC).
**Security considerations:** writes Muallim only (403 matrix); lookups by entry and student (PC3); parent and student responses carry no `recorded_by`, void fields or voided entries (PC7, S5); every write audited; audit rows insert-only.
**Unit tests:** portion validator edge cases (V4); audit diff; portion formatting; month grouping; rating and portion inputs.
**Integration tests:** D7, D10, D11, V4, V5, V10, PC1–PC3, PC7, S1, S2, S5 for progress; void and edit rules; summary; audit-log read.
**E2E tests:** Muallim records a sabaq and sees it; voids an entry with a reason; the parent sees the child's lesson; the student sees their lessons and history (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-054 — Attendance and Today (combines MU-021, MU-023, MU-025)
**Epic:** E4 + E5 · **Phase:** 3 · **Role:** Muallim (parents read) · **Priority:** Must

**Story:** As the Muallim, I want one Today screen where I mark the whole class's attendance and record the day's lessons for several students at once, so that daily entry takes minutes. Parents see their child's attendance month by month.

**Business value:** Makes daily use practical in class and gives parents attendance transparency.

**Decision (2026-12-09):** one session per student per day, so there is at most one attendance record per student per date (D9).

**Acceptance criteria**
1. **Mark attendance (MU-023):** `GET /attendance?date=` (Muallim) lists active students, plus anyone already marked that day, with their status (`present`, `absent`, `late`, `excused`) or unmarked. `PUT /attendance?date=` `{records: [{student_id, status, remarks?}]}` upserts all rows in one transaction. It is idempotent, and one invalid row (unknown or archived student, a student twice, a future date) saves nothing and names the row (V9). Changes are audited; nothing is deleted.
2. **Read attendance (MU-023, MU-025):** `GET /students/{id}/attendance?from=&to=` (scoped; defaults to the current month) returns the records and counts per status, with the attendance rate (present and late out of marked days).
3. **Bulk lessons (MU-021):** `POST /progress/bulk` `{entries: [...]}` (Muallim, up to 100) records lessons for several students in one transaction with the same rules as single entries (MU-053). One invalid row saves nothing, and every error names its row (`entries.<n>.<field>`).
4. **Today tab (MU-021):** the date (today by default, can be changed), and an Attendance view: each active student with Present, Absent, Late and Excused, *All present*, and Save. A Lessons view: shared subject and lesson type, and per student the portion and rating; blank rows are skipped, students marked absent are left out, and errors show on the right student.
5. **Month view (MU-023, MU-025):** a calendar month with each day's status shown by a letter and a colour (never colour alone), counts and the attendance rate, and previous and next month. Parents use it on their Attendance tab for the selected child; the Muallim sees it from a student's screen.
6. Absence notifications come with MU-039.

**Backend tasks:** `attendance_status` enum and `attendance_records` (migration `0007`); attendance service and routes; bulk progress route reusing the progress service.
**Mobile tasks:** Today tab (attendance and lessons views); `AttendanceMonth` component; parent Attendance tab; student-screen attendance section and month screen.
**Database tasks:** migration `0007`: `UNIQUE (student_id, attendance_date)`, index on `attendance_date`, remarks ≤ 300, `recorded_by`.
**Security considerations:** writes Muallim only (403 matrix); reads scoped (PC1, PC2, S1, S2); all-or-nothing writes; audit for every change.
**Unit tests:** summary and rate; month grid layout; bulk row error mapping.
**Integration tests:** D9; V9 for attendance and bulk lessons; idempotent upsert; PC and S isolation; summary counts.
**E2E tests:** Muallim marks the class and records lessons for three students from Today; the parent opens Attendance (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-055 — Homework (combines MU-028, MU-029, MU-034, MU-036)
**Epic:** E6 · **Phase:** 4 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As the Muallim, I want to assign homework to one student or several at once, see what is due or overdue across the class, and review each piece with a status, rating and remarks. Parents and students see what is to do and how it went.

**Business value:** Structured practice between classes, with accountability at home.

**Acceptance criteria**
1. **Assign (MU-028):**
   - `POST /students/{id}/homework` takes a title, optional instructions and subject, and assigned and due dates (due ≥ assigned; assigned not in the future).
   - `POST /homework` assigns the same homework to several students (1–200) in one transaction. One bad student saves nothing, and the error names the row.
   - Archived students and inactive subjects are refused.
2. **Read:**
   - The list (`?status=` repeatable, paged, by due date, newest first) and detail are scoped. An item is always fetched by its id **and** the student's id (PC3).
   - `GET /homework/due?on=&overdue=` (Muallim) lists unreviewed homework due on or before a day across students, with names, oldest first.
3. **Review (MU-029):**
   - `PATCH` sets the status (`completed`, `incomplete` or `excused`), `reviewed_on` (default today; not before assigned and not in the future), an optional rating (not for excused) and remarks.
   - A reviewed item can have its review corrected but cannot go back to `assigned` (409). Review fields on unreviewed homework → 422.
   - The title, instructions, subject and dates can be edited; voiding works as for lessons (a reason is required, the item is hidden from parents and students, it can't be edited again, and there is no delete).
   - Every change is audited, and the history shows on the item.
4. **Parent (MU-034):** the Homework tab shows the selected child's homework as **To do**, earliest due first, with *Overdue* and *Due today* stated in words as well as colour, and **Done**, with status, rating and remarks.
5. **Student (MU-036):** the same view on the student's own Homework tab.
6. **Muallim screens:**
   - a Homework section on the student screen (to-do count, latest items, *Assign homework*, *All homework*);
   - the item screen with Review, Edit, Void and history;
   - **Homework due**, under More: due and overdue across the class with a quick path to review, plus *Assign to several students*.
7. Notifications for assigned or reviewed homework come with MU-039.

**Backend tasks:** `homework_status` and `homework` (migration `0008`); homework service (assign, multi-assign, list, due, edit/review with transition rules, void); routes.
**Mobile tasks:** `features/homework`; Muallim student section, list, assign, multi-assign, item, review, edit, due screen; parent and student Homework tabs.
**Database tasks:** migration `0008`:
- CHECKs: D8 `due_on >= assigned_on`; reviewed requires `reviewed_on`; rating 1–5; void reason with void time.
- Indexes: (student, due_on) and a partial index on due_on for unreviewed, non-voided homework.

**Security considerations:** Muallim writes (403 matrix); scoped reads (PC1–PC3, S1, S2, S5); voided and `recorded_by` hidden from parents and students.
**Unit tests:** due state (overdue, due today, upcoming, reviewed); review form rules.
**Integration tests:** D8 and the other CHECKs; transitions (409/422); multi-assign all-or-nothing; due list; PC and S isolation; audit.
**E2E tests:** assign → review → the parent and student see the status (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-056 — Mistakes and corrections (combines MU-030, MU-031, MU-035, MU-037)
**Epic:** E7 · **Phase:** 4 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As the Muallim, I want to record a student's mistakes (what, where, how serious) and each later check of whether it is corrected, so that we can work on them and see improvement or recurrence. Parents and students see the mistakes to work on and their history.

**Business value:** Targeted teaching and focused practice at home.

**Acceptance criteria**
1. **Record (MU-030):** `POST /students/{id}/mistakes` takes:
   - a category (Qur'an: tajweed, makharij, harakat, memorization, fluency; Arabic: grammar, vocabulary, writing; other) and a severity (minor or major);
   - a description, the noticed date (not in the future), and an optional subject;
   - an optional location: the same portion rules as lessons, but not required;
   - an optional linked lesson entry, which must belong to the same student and not be voided (422 otherwise).
2. **Read:**
   - The list (filters `status`, `category`, `severity`; paged; newest noticed first) and detail are scoped and looked up by mistake **and** student (PC3).
   - The detail includes the correction history, newest first.
3. **Edit and void:**
   - `PATCH` changes the description, category, severity, subject, noticed date, location and lesson link — never the status.
   - Void works as for lessons; a voided mistake takes no more checks.
   - Changes are audited.
4. **Correction checks (MU-031):**
   - `POST …/corrections` appends a check `{checked_on, result: not_corrected|improving|corrected, remarks}`. Checks can't be edited or deleted.
   - The mistake's status follows the **latest** check by date (not corrected → open, improving → improving, corrected → corrected, with `corrected_on`), in the same transaction (V8).
   - A *not corrected* check after a correction reopens the mistake, and the history shows the recurrence.
   - A check's date can't be before the mistake was noticed or in the future.
5. **Parent (MU-035):** a Mistakes screen (from the parent Home) shows the selected child's mistakes with status, location, description and correction history. Major and open mistakes are stated in words.
6. **Student (MU-037):** the Mistakes tab shows the same view for the student.
7. **Muallim screens:**
   - a Mistakes section on the student screen (open count, latest, *Record mistake*, *All mistakes*);
   - the list with status filter and voided toggle;
   - record and edit, including a "Record a mistake" button on a lesson entry, which links the lesson and prefills the subject and location;
   - the mistake screen with *Add check*, the check history, Edit, Void and the change history.

**Backend tasks:** enums, `mistakes` and `mistake_corrections` (migration `0009`); mistakes service; routes.
**Mobile tasks:** `features/mistakes`; Muallim section, list, record, edit, detail with checks; parent screen; student tab.
**Database tasks:** migration `0009`:
- `mistakes` CHECKs: D12; the location rules as for lessons, but optional; non-blank description; void reason.
- `mistake_corrections`: append-only.
- Indexes as in DATABASE-DESIGN §3.9–3.10.

**Security considerations:** Muallim writes (403 matrix); scoped reads (PC1–PC3, PC7, S1, S2, S5); cross-student lesson links rejected; voided and `recorded_by` hidden from parents and students.
**Unit tests:** status from checks; the mistake form.
**Integration tests:** D12; V8 (status and check together, rollback); latest-by-date status and recurrence; cross-student link; isolation.
**E2E tests:** record a mistake → add checks → the parent and student see the status and history (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-057 — Revision (combines MU-032, MU-033, MU-038)
**Epic:** E8 · **Phase:** 4 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As the Muallim, I want to schedule revision of memorised portions, record how each went, and move a missed revision to another day without losing the record, so that memorised lessons are not forgotten. Parents and students see what is coming up and how recent revision went.

**Business value:** Retention of memorised portions, measured over time.

**Acceptance criteria**
1. **Schedule (MU-032):**
   - `POST /students/{id}/revisions` takes `{items: [{scheduled_for, subject_id?, …portion}]}`, 1–31 items, all-or-nothing. Item problems are named `items.<n>.<field>`.
   - The portion is required and uses the lesson rules. The date can be at most a year ahead.
   - An archived student takes no new revision.
2. **Read:**
   - The list (filters `from`, `to`, repeatable `status`, `newest_first`; paged) and detail are looked up by revision **and** student (PC3).
   - `GET /revisions/due?on=` (Muallim) lists pending revision scheduled up to that day across students who have not left, oldest first.
3. **Result (MU-033):** `PATCH` sets the status:
   - **done:** `completed_on` (default today, not in the future), an optional rating 1–5 and remarks;
   - **missed:** only for a revision scheduled up to today;
   - **cancelled:** at any time.
   - A recorded result never goes back to pending (409), but it can be corrected, unless the item was rescheduled (409).
   - A rating only goes with done. While pending, the date, subject and portion can be edited. Everything is audited.
4. **Reschedule:**
   - `POST …/{id}/reschedule` `{scheduled_for, mark_as?: missed|cancelled, remarks?}` creates a new pending item with the same subject and portion, linked by `rescheduled_from_id`.
   - A pending original is marked missed or cancelled. If no `mark_as` is given, it is marked missed once its day has come, otherwise cancelled.
   - The new date must be after the original's and not in the past. A done item, or one already rescheduled, can't be rescheduled (409).
   - Both views show the link (*Moved to …* / *Moved from …*).
5. **Database:**
   - CHECKs: `completed_on` is set exactly when the status is done (D14), a rating only when done, and the lesson portion rules (portion required).
   - `rescheduled_from_id` is unique.
6. **Parent and student (MU-038):**
   - The student's Revision tab, and a parent Revision screen from Home, show:
     - **Upcoming**: pending items grouped by date, with overdue ones stated in words;
     - **Recent results**: done and missed, with rating and remarks.
7. **Muallim screens:**
   - a Revision section on the student screen (next items, overdue count, *Schedule revision*, *All revision*);
   - the list (Upcoming / Results / All);
   - **schedule**: one revision, or *Spread pages over days*, which splits a page range evenly over 1–14 days from a start date, with a preview;
   - the revision screen: record the result, reschedule, edit while pending, and the change history;
   - *Revision due* from More (overdue and today across students).

**Backend tasks:** `revision_status`, `revision_items` (migration `0010`); revision service; routes.
**Mobile tasks:** `features/revision`; Muallim section, list, schedule (with the page planner), detail with result and reschedule, edit, due screen; parent screen; student tab.
**Database tasks:** migration `0010` with the CHECKs above and the DATABASE-DESIGN §3.11 indexes.
**Security considerations:** Muallim writes (403 matrix); scoped reads (PC1–PC3, PC7, S1, S2, S5); `recorded_by` hidden from parents and students.
**Unit tests:** result transitions; the page planner; grouping by date.
**Integration tests:** D14 and the other CHECKs; batch all-or-nothing; transitions and 409s; reschedule keeps history and is atomic; due list; isolation.
**E2E tests:** schedule a week of revision → mark done / reschedule a missed one → the parent and student see it (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-058 — Notifications (combines MU-039, MU-040)
**Epic:** E9 · **Phase:** 5 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a parent or student, I want to be told when a lesson, homework, mistake, correction, absence or revision is recorded, and see these in one list with an unread count, so that I stay informed without checking every screen.

**Business value:** Timely engagement at home.

**Acceptance criteria**
1. **Events (MU-039):** each creates notifications in the **same transaction** as the record (API-DESIGN §4):

   | Event | Type | Recipients |
   |---|---|---|
   | Lesson recorded (single or Today bulk) | `progress_recorded` | parents + student |
   | Homework assigned (one or several students) | `homework_assigned` | parents + student |
   | Homework reviewed for the first time | `homework_reviewed` | parents + student |
   | Major mistake recorded | `mistake_recorded` | parents + student |
   | A check moves a mistake to corrected | `mistake_corrected` | parents + student |
   | Attendance newly marked absent | `absence_recorded` | parents |
   | Revision scheduled (one per batch) | `revision_due` | student |

2. **Recipients:** active linked parent accounts, plus the student's own login if active. Unlinked parents and other students receive nothing, and archived students generate none.
3. **Text:**
   - a short title and body naming the child and the record (subject, portion, title, due date, status);
   - never the Muallim's private notes or `recorded_by`.
   - Each notification links to its record (`entity_type`, `entity_id`) and child (`student_id`).
4. **Withdrawal:** voiding a lesson, homework or mistake deletes the notifications about it.
5. **Read (MU-040):**
   - `GET /notifications` (own only, newest first, `?unread=true`, paged);
   - `GET /notifications/unread-count`;
   - `POST /notifications/{id}/read` (404 if not own, S4);
   - `POST /notifications/read-all` (only own).
   - These are self-service routes for every role.
6. **Mobile:**
   - Parents: the Alerts tab lists notifications, and the tab shows the unread count as a badge.
   - Students: an *Alerts* button in the header shows the count and opens the list.
   - Unread items are marked in words, with *Mark all as read*.
   - Tapping a notification marks it read and opens the related screen, selecting that child for parents.
   - The Muallim receives none in v1.

**Backend tasks:** `notification_type`, `notifications` (migration `0011`); notification service (recipients, templates, withdraw) called from the progress, homework, mistakes, attendance and revision services; routes.
**Mobile tasks:** `features/notifications`; parent Alerts tab with badge; student Alerts header button and screen.
**Database tasks:** migration `0011` with the DATABASE-DESIGN §3.13 indexes; CHECKs for non-blank title and body.
**Security considerations:** recipient selection (only linked parents and the student's own login); S4; no private notes in text.
**Unit tests:** message templates; the badge.
**Integration tests:** each event and its recipients; unlinked parent and archived student receive nothing; rollback removes the notification; withdrawal on void; S4; read-all only affects own.
**E2E tests:** a lesson is recorded → the parent sees the badge, opens the notification and lands on the child's lessons (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-059 — Dashboards (combines MU-041, MU-042, MU-043)
**Epic:** E10 · **Phase:** 5 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As the Muallim, I want a home screen of today's work, and as a parent or student a home screen of the child's latest lessons, homework, mistakes, attendance and revision, so that everyone knows at a glance what needs attention.

**Business value:** Daily planning for the Muallim; a quick check-in for families.

**Acceptance criteria**
1. **`GET /dashboard`** returns one payload per role, told apart by `role`. `?on=` is the caller's today (default: the server's).
2. **Muallim (MU-041):**
   - active and paused students;
   - today's register (expected, marked, and present/absent/late/excused);
   - homework due today and overdue;
   - revision due today and overdue;
   - open and open-major mistakes.
   - All of these leave out archived students.
   - Recent work: up to 8 lines, newest first. Repeats for one student (a scheduled week) and a marked class are merged with a count.
3. **Parent (MU-042):**
   - `?student_id=` for a linked child (404 otherwise, PC5); the default is the first child by name.
   - The payload has the latest 3 lessons and the lessons in the last 30 days; pending and overdue homework with the next 3 by due date; open and major mistakes; attendance this month; overdue revision with the next 3.
   - No voided records and no private fields.
4. **Student (MU-043):** the same view for themself; another `student_id` → 404.
5. **Mobile:**
   - **Muallim Home:** tiles for students, today's attendance, homework, revision and major mistakes, each opening its screen. Attention is stated in words (e.g. "2 overdue"). Then the recent work list.
   - **Parent Home:** the child switcher, then that child's tiles and lists, each leading to the detailed tab or screen.
   - **Student Home:** the same for themself.
   - Loading, error (retry), empty and pull-to-refresh states.

**Backend tasks:** dashboard service (aggregate queries reusing the due lists and register); `GET /dashboard`.
**Mobile tasks:** `features/dashboard` (stat tiles, sections); the three Home tabs.
**Database tasks:** None (existing indexes).
**Security considerations:** PC5; S-series; public schemas only for parents and students.
**Unit tests:** stat tile text; activity lines.
**Integration tests:** counts against fixtures; PC5; student cannot pass another `student_id`; voided and archived left out; activity merging.
**E2E tests:** each role's Home loads and leads to the detail screens (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-060 — Reports (combines MU-044, MU-045)
**Epic:** E10 · **Phase:** 5 · **Role:** Muallim, Parent, Student · **Priority:** Should

**Story:** As the Muallim, I want a student's progress over a period and a class table for the same period, so that I can discuss progress with parents and spot who is falling behind. Parents and students see the same report for their own scope.

**Business value:** Evidence-based parent conversations; a whole-class overview.

**Acceptance criteria**
1. **Period:** `?from=&to=` (inclusive). The default is the current month. A range ending before it starts, or longer than a year, → 422. Only non-voided records count.
2. **`GET /students/{id}/report` (MU-044):** the Muallim for any student, a parent for a linked child, a student for themself; anyone else → 404 (PC2, S2). Figures:
   - **Lessons:** total, average rating, outcomes, and by type and by subject (count and average rating), by `entry_date`.
   - **Homework** due in the period: completed, incomplete, excused, still assigned. Completion % = completed ÷ (completed + incomplete).
   - **Mistakes:** noticed in the period (and how many major), corrected in the period, and noticed in the period but still open.
   - **Attendance:** counts by status; % = present + late ÷ marked (as on the attendance screen).
   - **Revision** scheduled in the period: done, missed, cancelled, pending, and moved (rescheduled). Completion % = done ÷ (done + missed), not counting moved items.
   - Every % is `null` when nothing counts (no zero-denominator errors).
3. **`GET /reports/class` (MU-045):** Muallim only (P3). One row per active or paused student, by name: lessons, average rating, homework %, mistakes still open, attendance %, revision %.
4. **Mobile:**
   - The Muallim's Reports tab shows the class report. Each row says "Needs attention" with the reason in words: low attendance, homework behind, revision behind, or no lessons. A row opens the student's report.
   - The student report screen opens from the student page (Muallim), from the parent's Home (for the chosen child) and from the student's Home.
   - Period choice: this month, last month, last 3 months.
   - Loading, error (retry) and empty states.

**Backend tasks:** report service (grouped aggregates for one or many students); the two routes.
**Mobile tasks:** `features/reports`; `muallim/(tabs)/reports.tsx`; `muallim/students/[studentId]/report.tsx`; `parent/report.tsx`; `student/report.tsx`.
**Database tasks:** None (existing indexes).
**Security considerations:** PC2/S2 scoping, P3; no private fields (figures only).
**Unit tests:** percentages, including zero denominators; period presets; attention reasons.
**Integration tests:** figures match fixtures; voided left out; PC2/S2; P3; range validation.
**E2E tests:** view a monthly report and the class report (component tests through the real router plus a live API run; device run manual).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-061 — Security review and privacy requests (combines MU-049, MU-050)
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim, Parent · **Priority:** Must

**Story:** As the Muallim, I want the app reviewed for security issues before launch, and a safe way to export or delete a child's data when a family asks, so that families can trust it with their children's data.

**Business value:** Trust, privacy and launch readiness.

**Acceptance criteria**
1. **Dependency audit (MU-049):** `pip-audit` (backend) and `npm audit` (mobile) are run. High and critical issues are fixed, or documented with the reason they don't apply.
2. **Review (MU-049):**
   - authentication and sessions;
   - permission coverage for writes and for reads of student data;
   - logging (no tokens, passwords or personal data);
   - CORS, security headers, API docs exposure in production;
   - secrets in the mobile bundle.
   - Findings, fixes and accepted risks go in `docs/development/SECURITY-REVIEW.md`.
3. **Export (MU-050):** `python -m app.cli export-student STUDENT_ID --out FILE`.
   - The JSON has the student, their login ID, linked parents, lessons, attendance, homework, mistakes with checks, revision and notifications. Voided records are included and marked.
   - It never contains password hashes, tokens or other students' data.
   - The file is created owner-only and an existing file is never overwritten.
4. **Deletion (MU-050):** `python -m app.cli delete-student STUDENT_ID`.
   - It first lists what will be removed, then asks the operator to type the student's full name. Anything else cancels.
   - In one transaction it removes:
     - the student's learning records and notifications;
     - parent links;
     - the student's login account;
     - parent accounts left with no other linked child;
     - audit rows about all of these.
   - It writes one audit entry (`delete_student_data`) with counts only and no names or IDs.
   - Other students and their families are untouched.
   - CLI only: there is no HTTP route.

**Backend tasks:** fixes found by the review; `export-student` and `delete-student` commands.
**Mobile tasks:** fixes found by the review.
**Database tasks:** ordered deletion respecting foreign keys (revision chains, mistakes linked to lessons).
**Security considerations:** this story. The deletion is permanent apart from backups, which the procedure must mention.
**Unit tests:** export serialiser; confirmation handling.
**Integration tests:** export has only that student's data; deletion removes exactly the listed rows and leaves the others intact; wrong confirmation changes nothing; security headers and docs exposure.
**E2E tests:** commands run against the dev database copy in Docker (manual, recorded).
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-062 — Production server and backups (combines MU-046, MU-047)
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim · **Priority:** Must

**Story:** As the Muallim, I want the app's server running securely online with nightly backups that can be restored, so that families can use it from anywhere and years of student history are never lost.

**Business value:** The app becomes usable in real life, and its data is safe.

**Acceptance criteria**
1. **`docker-compose.prod.yml`:**
   - `db` (PostgreSQL 16, no published port, named volume);
   - `migrate` (one-off `alembic upgrade head`); `api` starts only after it succeeds;
   - `api` (the existing non-root image, `ENV=prod`, docs off, not published);
   - `caddy` (80/443, automatic HTTPS, request-size limit, access log without query strings).
   - All secrets come from a server-side env file that is never committed; the stack refuses to start without them.
2. **Sign-in rate limit per client address**, in the API: too many attempts from one address within the window → 429 `RATE_LIMITED` with `Retry-After`. The client address comes from the proxy's `X-Forwarded-For`, trusted only from inside the Docker network.
3. **Backups (MU-047):**
   - A nightly `pg_dump`, encrypted with GPG to the owner's public key (the server holds no private key).
   - Copied off the server with rclone. 30 days are kept off-site and 7 on the server.
   - The script exits non-zero and logs on any failure.
4. **Restore:** a script that decrypts (on the machine holding the private key), restores into a fresh database and runs smoke checks (migration version, row counts). The restore is tested once.
5. **Deployment guide** in `docs/`:
   - server preparation, firewall (SSH, 80, 443 only), DNS;
   - secrets, first run and `create-muallim`;
   - updates, backups and restore;
   - the privacy-request commands.
6. **Verification:** the production stack runs locally with Caddy's internal certificate. The smoke check is health, login, headers, the database not reachable from outside, and docs off. A backup → restore round trip runs locally. The smoke test on a real server is done once the owner provides it.

**Backend tasks:** rate limiter; compose, Caddy, scripts.
**Mobile tasks:** None.
**Database tasks:** production volume; backup and restore.
**Security considerations:** firewall; secrets only in the server env file; Swagger off; DB not published; encrypted backups; least privilege for the backup key.
**Unit tests:** rate limiter window.
**Integration tests:** 429 after the limit; addresses counted separately; the limit resets.
**E2E tests:** local production stack smoke test and backup/restore round trip (recorded); staging host smoke test after the owner provides one.
**Definition of Done:** Standard DoD, plus each covered story marked Done in the backlog.

### MU-063 — Privacy policy and store privacy details
**Epic:** E11 · **Phase:** 6 · **Role:** Muallim, Parent, Student · **Priority:** Must

**Story:** As a parent, I want to read how my child's data is used, from the app and from its store page, so that I can trust the app with it.

**Business value:** Both app stores require a privacy policy; families get a clear answer.

**Acceptance criteria**
1. **The page:** Caddy serves a privacy policy page at `/privacy` on the API domain.
   - It covers what is collected, why, who can see it, retention (records, backups, logs), children, requests (export, correction, deletion), security and contact.
   - The operator's name and contact come from `deploy/.env.prod`, and the stack refuses to start without them.
2. **In the app:** a *Privacy policy* link on the sign-in screen and in the account section of each role opens `<API origin>/privacy`.
3. **Store answers:** `docs/product/STORE-PRIVACY.md` gives the answers for App Store *App Privacy*, Google Play *Data safety*, age rating and the children's-data notes.
4. **Log retention:** container logs rotate by size, so server logs are kept for a bounded time.
5. **Verification:** the page is checked on the local production stack, with its headers and a missing setting refused.

**Backend tasks:** none (Caddy and compose only).
**Mobile tasks:** privacy link and the URL helper.
**Database tasks:** none.
**Security considerations:** the page sends no scripts (strict CSP); no personal details in the repository.
**Unit tests:** privacy URL from the API URL.
**Integration tests:** the link opens the right URL on the sign-in screen and in the account section.
**E2E tests:** the page on the local production stack.
**Definition of Done:** Standard DoD; the owner reviews the policy text before launch.

### MU-064 — Offline Today screen
**Epic:** E4 · **Phase:** Later (optional) · **Role:** Muallim · **Priority:** Should

**Story:** As the Muallim, I want to record attendance and lessons on the Today screen with no signal, so that a classroom without internet does not stop me recording the day.

**Business value:** Removes the roadmap's "poor connectivity in classroom" risk.

**Acceptance criteria**
1. **Opening the app offline:** a signed-in Muallim stays signed in with the last known account, and the account is checked again once online. A rejected session still signs out.
2. **Working offline:**
   - Today works offline for any date: the class list, subjects and surahs come from the phone's copy, saved whenever they were last loaded.
   - Saving attendance or lessons without a connection keeps the save on the phone (the outbox) and says so.
   - Marks and lessons waiting to be sent stay visible.
3. **Sending:**
   - Waiting saves are sent in the order made, automatically when the connection returns, when the app opens, and with *Send now*.
   - Resending lessons never creates duplicates: each lesson carries an ID made on the phone, and the server returns the existing lesson for a known ID.
   - A save the server rejects (for example a student who has left) stays in the list with the reason, and can be discarded.
4. **Signing out:**
   - The account section warns when saves are waiting.
   - Sign-out removes the outbox and the phone's copies.
   - Another account never sees them.

**Backend tasks:** optional `id` on bulk lesson rows; replay returns existing entries; an ID owned by another student or Muallim is refused.
**Mobile tasks:** network status; cached user; roster, subjects and surahs storage; outbox and sender; Today banner; sign-out warning.
**Database tasks:** none (client-supplied primary keys).
**Security considerations:** phone storage is per account and removed on sign-out; no tokens in AsyncStorage; the server still checks every row.
**Unit tests:** outbox order, failure handling, storage keyed per user.
**Integration tests:** bulk replay idempotent; foreign ID refused; offline save, then reconnect sends once; rejected save shown; offline start signed in.
**Definition of Done:** Standard DoD.

### MU-065 — Homework acknowledgement and push notifications
**Epic:** E9 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Should

**Story:** As a parent, I want to mark homework as seen and get phone notifications, so that the Muallim knows I saw it and I do not have to open the app to find out what is new.

**Business value:** Closes the loop between the Muallim and the family. News reaches families without them having to check the app.

**Acceptance criteria**
1. **Seen:**
   - A linked parent can mark homework that is still to do as seen.
   - The first time is kept; marking it again changes nothing.
   - The action is recorded in the audit log.
   - Students cannot mark homework as seen, and the Muallim cannot either. Other parents, and voided homework, get "not found".
2. **Who saw it:**
   - The Muallim sees which parent marked it, and when.
   - Parents and students see that a parent has seen it.
3. **Turning notifications on:**
   - Parents and students can turn on phone notifications from their Profile. Nothing is asked when the app opens.
   - Once allowed, the phone is registered again quietly at each sign-in.
   - If the phone refuses, the Profile says so and offers the phone's settings.
   - If registering fails, the Profile says so and offers to try again.
4. **What is sent:**
   - Every in-app alert is also pushed to the recipient's phones.
   - A push is sent only after the save commits, and never for a save that was rolled back.
   - A push carries the alert's short title only (for example "Homework for Aisha Khan"), never details, remarks or notes.
5. **When pushes stop:**
   - Signing out removes the phone.
   - Signing out everywhere, a password reset or a deactivated account removes all of that person's phones.
   - Phones Expo reports as no longer registered are removed.
6. **Opening a notification:** tapping it opens the person's alerts. One arriving while the app is open refreshes the unread count.
7. **Turned off by default:** push is off until the operator turns it on (`PUSH_ENABLED`). It is not offered without an Expo project or to the Muallim.

**Backend tasks:** `homework.seen_at`/`seen_by`; `POST …/homework/{id}/seen`; `push_devices` table; `PUT /devices` and `POST /devices/remove`; push queue sent after commit through Expo in a background thread.
**Mobile tasks:** expo-notifications; push provider (permission, token, sign-out removal, tap and arrival handling); Profile setting; *Mark as seen*; Muallim "Seen by a parent".
**Database tasks:** migration 0012.
**Security considerations:** a parent's only write, limited to their linked children; you can only remove your own phone; a token moves to whoever registers it last; minimal push text (it passes through Expo, Apple and Google); privacy policy updated.
**Unit tests:** sender batching and unregistered tokens; token format.
**Integration tests:** seen once, by linked parents only; registration and removal; push after commit only; nothing pushed when off; app permission, register, sign-out removal and tap flows.
**Definition of Done:** Standard DoD.

### MU-066 — Share reports as PDF
**Epic:** E10 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Could

**Story:** As the Muallim or a parent, I want to save or share a report as a PDF, so that I can keep it, print it or send it to the family or the madrasa.

**Business value:** Fulfils the roadmap's "PDF reports". Reports can be kept and shared outside the app.

**Acceptance criteria**
1. **Who can share what:**
   - The student report has *Share as PDF* for every reader, each within what they can already see.
   - The class report has it for the Muallim.
2. **What the PDF shows:**
   - The same figures as the screen, for the chosen period.
   - The student's name or "Class report", the period, and the date it was made.
   - The "how it is counted" note.
3. **How it is made:**
   - The PDF is made on the phone from the report already loaded. Nothing new is sent to the server, and no copy is kept on a server.
   - Names and text in any script (for example Arabic) appear correctly; text is escaped.
4. **Sharing:**
   - The phone's share sheet opens with the PDF (save to Files, print, send).
   - On the web, the browser's print dialog opens instead.
   - If the PDF cannot be made, the screen says so.
5. **When it's available:** the button appears only once a report is loaded.

**Backend tasks:** none.
**Mobile tasks:** expo-print and expo-sharing; HTML builder for both reports; *Share as PDF* buttons.
**Database tasks:** none.
**Security considerations:** only data the reader already sees; HTML-escaped; the file is in the app's cache and shared only by the person's choice.
**Unit tests:** HTML builder (escaping, figures, period, class rows).
**Integration tests:** share button per role; PDF made and shared; error shown; web prints.
**Definition of Done:** Standard DoD.

### MU-067 — Dark theme, Urdu and right-to-left layout
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Could

**Story:** As a parent, I want the app in Urdu, and in dark colours at night, so that the whole family can read it comfortably.

**Business value:** Fulfils the roadmap's "Urdu/RTL" and "dark mode": the app reaches families who read Urdu more easily than English.

**Acceptance criteria**
1. **Choosing:** every account section has *Display and language*:
   - Language: phone setting, English or Urdu.
   - Appearance: phone setting, light or dark.
   - The choice is kept on the phone for every account, and the app opens with it.
2. **Phone setting:**
   - Urdu on a phone set to Urdu; English otherwise, including on phones set to Arabic.
   - Dark when the phone is dark.
3. **Urdu:**
   - Every screen's text is in Urdu, with the same placeholders filled.
   - Dates use Urdu month names and the calendar uses Urdu weekdays.
   - Text uses the bundled Naskh font with taller lines.
   - The layout is right to left. React Native applies a new direction from the next start, and the app says so.
   - A PDF made in Urdu is marked as Urdu, right to left.
4. **Dark theme:**
   - Every screen, header, tab bar, status bar and the splash screen follow the chosen colours.
   - Every text and background pair meets WCAG AA (4.5:1) in both palettes.
5. **Not translated:** server messages (for example validation errors) stay in English, as do names and content people typed.

**Backend tasks:** none.
**Mobile tasks:** dark palette and themed styles; preferences store and provider; Urdu strings; month and weekday strings; Urdu font variants; expo-localization; app config (`userInterfaceStyle: automatic`, RTL plugin, dark splash).
**Database tasks:** none.
**Security considerations:** preferences hold no personal data and stay on the phone.
**Unit tests:** Urdu keys and placeholders match English; dark palette contrast; language resolution; dates in Urdu.
**Integration tests:** choose Urdu (text, saved, right to left); opens in saved language; follows phone language; Arabic phone stays English; dark follows the phone and can be changed; themed components.
**Definition of Done:** Standard DoD; Urdu text reviewed by a native speaker before release.

### MU-068 — Quran reader with tap-to-mark lessons
**Epic:** E4 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Should

**Story:** As the Muallim, I want to open the Quran in the app and tap where the lesson starts and where the student stopped, so that I don't have to type surah and ayah numbers.

**Business value:** Recording a lesson is faster and has fewer mistakes. Families can read the exact portion in the app.

**Acceptance criteria**
1. **The text:**
   - The full Quran, Tanzil's verified Uthmani text, unchanged, is in the app and works offline. It is shown in the Amiri Quran font.
   - The reader shows Tanzil as the source, with its notice and a link to tanzil.net.
2. **Reading:**
   - Surah by surah, with ayah numbers. Each page and juz start of the Madani mushaf (604 pages) is marked.
   - Go to any surah, page or juz.
3. **Marking:**
   - From the lesson form, the Today lesson rows, the mistake form and the revision form, *Choose in the Quran* opens the reader.
   - The Muallim taps the first ayah, then the last. The range is highlighted and can run across surahs.
   - *Use this portion* fills the form: surah and ayahs, or pages when the form is measured in pages. The mistake form takes a single ayah.
   - The typed fields stay, for corrections.
4. **Where to start:**
   - The reader opens at the portion already in the form.
   - Otherwise it opens just after where the student last stopped in that subject; otherwise at Al-Fatiha.
5. **Families:** parents and students can open a lesson's ayahs in the reader, with the lesson highlighted.
6. **Accessibility:** every ayah is a button named with its surah and number, and says whether it is selected.

**Backend tasks:** none (the lesson already stores surah, ayah and page ranges).
**Mobile tasks:** Quran data module and mushaf page/juz index; Amiri Quran font; reader component and screen; picker modal; buttons in the four forms; lesson card link.
**Database tasks:** none.
**Security considerations:** none new. The text is bundled, nothing is sent.
**Unit tests:** the text is complete and unchanged (checksum); page and juz lookup; range ordering; start point.
**Integration tests:** pick a range in the lesson form and save it; Today row; mistake single ayah; pages mode; opens at last stopping point; family opens a lesson in the reader.
**Definition of Done:** Standard DoD; the reader checked on a phone.

### MU-069 — Online classes with a private meeting link per student
**Epic:** E12 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Should

**Story:** As a Muallim teaching online, I want each student to have their own Zoom or Google Meet link, and to invite one student at a time, so that only the student I call joins the class.

**Business value:** Classes can be held online without sharing one public link with the whole class; the student joins with one tap from the app.

**Acceptance criteria**
1. **Each student's link:** on a student's screen, the Muallim saves a meeting link and chooses Zoom or Google Meet.
   - Only real meeting links are accepted: `https://…zoom.us/j/…` (or `/my/…`) for Zoom, `https://meet.google.com/abc-defg-hij` for Meet.
   - A link can belong to one student only: the same link on a second student is refused and names nobody.
   - The link can be changed or removed. Changes are audited.
2. **Invitation:** *Send invitation* opens the class for that student for 15–180 minutes (60 by default).
   - The student's login and linked parents get an in-app notification and a push: "Online class for <name>", naming Zoom or Google Meet. The link itself is never in a notification.
   - A new invitation replaces an open one. Archived students and students without a link can't be invited.
3. **Joining:** while an invitation is open, the student (and their linked parents) see *Join class* on their home screen; it opens the meeting in Zoom or Meet. The first join is recorded and the Muallim sees "Joined".
   - No one else sees the link: other students, other families and expired or ended invitations get nothing.
4. **Muallim:** the student's screen shows the open invitation (until when, joined or not), *Start meeting* (opens the link) and *End invitation*.
5. **Limits, said in the app:** the app keeps each link private to one student, but Zoom and Meet decide who gets in. The Muallim is told to keep the waiting room on (Zoom) or admit people (Meet).

**Backend tasks:** `meeting_rooms` and `meeting_invitations` tables; room, invitation, end and joined routes; notification type `meeting_invitation`; audit.
**Mobile tasks:** student meeting section and link screen (Muallim); *Join class* card for student and parent homes; notification label; strings in English and Urdu.
**Database tasks:** migration 0013 (two tables, a unique link, one open invitation per student, a notification type).
**Security considerations:** the link is returned only to the Muallim and, while an invitation is open, to that student and their linked parents; never in notifications, pushes or logs; links are scoped through the student (404 outside scope).
**Unit tests:** link checks for both providers.
**Integration tests:** save, change, remove, duplicate link; invite, replace, end, expire; who sees the link; joined; notifications without the link; permission matrix; app flows for Muallim, student and parent.
**Definition of Done:** Standard DoD; checked with a real Zoom and Meet link on a phone.

### MU-070 — Books read in the app, with tap-to-mark pages
**Epic:** E4 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Should

**Story:** As a Muallim teaching the Qaida or any other book, I want the book inside the app, so that I mark where the student started and stopped by tapping its pages, as I do in the Quran.

**Business value:** Every subject, not only the Quran, is marked from the real book; parents and students see exactly which pages were taught.

**Acceptance criteria**
1. **Adding a book:** the Muallim's *Books* screen adds a book with a title and, optionally, a subject.
   - **PDF:** chosen on the phone, up to 30 MB and 2,000 pages.
   - **Link:** an `https://` link straight to a PDF. The server downloads it once and keeps a copy. Links to private or local network addresses are refused, and so is anything that isn't a PDF.
   - Books can be renamed, moved to another subject and archived. Archived books are hidden from new lessons, but old lessons still open them.
2. **Reading:** a book opens as its pages, one under the other, with *Go to page*. Pages are images made on the server, so nothing extra is needed on the phone.
3. **Marking:** in the lesson form and each Today row, when the subject has books and the portion is measured in pages, *Choose in the book* opens the book.
   - With several books, the Muallim picks one first.
   - It opens at the page in the form; otherwise after the student's latest lesson in that book; otherwise page 1.
   - Tap the first page, then the last (in either order); *Use these pages* fills the pages and keeps the book.
   - Subjects with a book start in pages mode.
4. **Lessons:** a lesson saves its book. Pages must be within the book.
   - Lesson cards show the book's title with the pages, and *Open in the book*, which opens it at those pages, highlighted. This is for anyone who can see the lesson.
5. **Storage:** the PDF is kept in the database, so the existing encrypted nightly backup includes it. Page images are a cache that can be deleted at any time.

**Backend tasks:** `books` and `book_files` tables; `progress_entries.book_id`; upload (multipart), link import with network checks, list, edit and archive routes; page images with a short-lived signed address; lesson validation and responses.
**Mobile tasks:** Books screen and add form (document picker); book reader; picker in the lesson form and Today rows; book in lesson cards; *Open in the book*; strings in English and Urdu.
**Database tasks:** migration 0014.
**Security considerations:**
- Uploads are checked as PDFs and size-limited. The proxy allows larger bodies only on the upload route.
- Link imports use HTTPS, public addresses only (checked after resolving, and the connection goes to the checked address), a size cap, a time limit and a limited number of redirects.
- Page addresses carry a signed token that expires, scoped to one book, so images load without the account token. Books are teaching material, not personal data.
**Unit tests:** link address checks; page token; PDF checks.
**Integration tests:** upload, link import, refusals; pages and tokens; lesson with book (validation, response); permission matrix; app flows (add a book, mark pages in the form and in Today, open from a lesson card).
**Definition of Done:** Standard DoD; a real Qaida PDF checked on a phone.

### MU-071 — Professional icons and a more polished look
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Could

**Story:** As a Muallim, parent or student, I want clear, professional icons across the app, so I find things at a glance and the app feels polished.

**Business value:** A familiar, tidy look builds trust with families and makes the app quicker to use, especially for people who read English or Urdu slowly.

**Acceptance criteria**
1. **Tabs:** every role's bottom tabs show an icon above the label; the active tab is highlighted.
2. **Actions:** main actions (record a lesson, choose in the Quran or a book, join a class, add a book, save, sign out…) carry a leading icon.
3. **Menus and lists:** the Muallim's *More* tab is a menu of rows with icons and a chevron; list rows and empty screens show an icon; home cards have an icon beside their title.
4. **Theme and access:** icons follow light and dark themes and are hidden from screen readers (the labels stay). They work in Expo Go: Material Symbols on Android, SF Symbols on iOS (`expo-symbols`).

**Out of scope:** a new colour scheme or app logo.

### MU-072 — A calm, designed look
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Could

**Story:** As a Muallim, parent or student, I want the app to look like it was designed by a person, calm and consistent, so it feels professional and what matters stands out.

**Business value:** A restrained, consistent look builds trust with families; when colour and decoration are rare, the things that need attention are easy to see.

**Acceptance criteria**
1. **Palette:** one accent (deep emerald) on calm warm neutrals, in light and dark themes. Status colours only where they mean something.
2. **Headers:** sit on the page (no coloured bar) with an emerald back arrow; the Muallim's Home and sign-in have none.
3. **Lists:** rows are grouped in one panel with hairline dividers under a small heading; people show as initials; an "Active" chip shows only for students who are not active.
4. **Restraint:** no icon badges on rows, tiles or headings and no icons on buttons (except *Join class*); flat surfaces, no shadows; sign-in is a wordmark and the form.
5. **Screens:** the student screen leads with the person (initials, name, status, enrolment), Edit and Progress report side by side, and Archive at the end as red words.
6. **Readable:** every text/background pair used together meets WCAG AA (4.5:1) in both themes; a test checks them.

**Out of scope:** a logo, custom fonts for English.

### MU-073 — Real downloaded icons (Lucide)
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Could

**Story:** As a Muallim, parent or student, I want proper, consistent icons, so the app looks professionally made on every phone.

**Business value:** One drawn icon set looks the same on every device; the platform symbol fonts looked different on Android and iOS.

**Acceptance criteria**
1. **A real set:** Lucide (ISC licence), downloaded as SVG files and kept in the repo with the licence (`mobile/assets/icons/lucide`).
2. **Same everywhere:** drawn with `react-native-svg` (included in Expo Go), so Android, iOS and the web match.
3. **Maintainable:** `scripts/build_ui_icons.py` turns the SVGs into `iconShapes.ts`; adding an icon is one line in `icons.txt`.
4. **Access:** icons stay decorative and hidden from screen readers (`aria-hidden` on the web), take theme colours, and mirror in Urdu.
5. `expo-symbols` is removed.

**Out of scope:** new places for icons (MU-072 keeps them sparing).

### MU-074 — Blue brand and a richer, designed layout
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim, Parent, Student · **Priority:** Could

**Story:** As a Muallim, parent or student, I want the app in a blue brand with a richer, well-designed layout, so it feels like a polished, professional product rather than a plain form.

**Business value:** After MU-072 the app read as too plain; a warm welcome, quick actions and clear visual structure make daily use faster and the app more inviting for families.

**Acceptance criteria**
1. **Brand:** royal blue (`#2155D6`) on cool soft neutrals, in light and dark; every text/background pair passes WCAG AA.
2. **Welcome card:** each home screen opens with a blue card: who it's for, "Assalamu alaikum, <first name>" and today's date.
3. **Quick actions** on the Muallim's home: Today's class, Students, Homework, Reports.
4. **Icon squares:** home tiles and recent work show an icon in a blue tinted square; red when something is overdue (the words say so too).
5. **Depth:** soft shadows and rounder corners (16) on cards, tiles and lists.
6. **Avatars:** initials in one of eight soft hues from the name, each readable (AA).
7. **Student screen** opens with a blue card holding the student's initials, name, status and enrolment.

**Out of scope:** a logo; custom fonts.

### MU-075 — WhatsApp for families, and real Zoom, Google Meet and WhatsApp logos
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim (Parent, Student see the logos) · **Priority:** Could

**Story:** As a Muallim, I want to reach a student's parents on WhatsApp from the app, with ready messages for an open class or a recorded lesson. I also want Zoom, Google Meet and WhatsApp shown with their real logos, so I can contact families fast and recognise each service at a glance.

**Business value:** Families already use WhatsApp. One tap from the right screen, with the message already written, saves the Muallim time every day.

**Acceptance criteria**
1. **Contact:** the parent screen and a student's parent list offer *Message on WhatsApp* when the parent has a usable number. `+92…` and `0092…` keep their code; a local `0300…` gets 92; anything too short or too long gets no button.
2. **Class open:** while an invitation is open, each parent with a number gets *Tell <name> on WhatsApp*, with a ready message to open the Muallim app to join. The class link is never in the message: families open it in the app (MU-069).
3. **Lesson:** a recorded (not voided) lesson offers *Send to <name> on WhatsApp*, with the portion, date, outcome and rating.
4. **Nothing sent by the app:** WhatsApp opens (`https://wa.me/…`) with the message for the Muallim to check and send. If it can't be opened, the app says so.
5. **Real logos:** from Simple Icons (CC0; licence in `mobile/assets/icons/brands`), in each brand's colour, or white on a filled button. They appear on the Zoom and Google Meet choice, the saved link, *Start meeting*, the family's *Join class*, and every WhatsApp button. Logos are decorative; the words name the service.
6. The phone help text asks for the country code.

**Out of scope:** sending messages from the server (WhatsApp Business API); messages from parents to the Muallim.

### MU-076 — Start class in one tap, in the student's own meeting
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim · **Priority:** Should

**Story:** As a Muallim, I want to tap a student's Zoom or Google Meet button and go straight into that student's own meeting, with the student invited at the same time. Each student always keeps the same meeting ID.

**Business value:** Starting a class goes from several taps across screens to one, and the Muallim can never open the wrong student's meeting.

**Acceptance criteria**
1. **One meeting per student:** each student has one saved link, and its meeting (Zoom meeting ID or personal link, Meet code) belongs to no other student (MU-069 rule). The student screen shows it: *Meeting ID 812 3456 7890*, *Personal link …* or *Meeting code abc-defg-hij*.
2. **Start in one tap:** on the student screen, *Start Zoom meeting* or *Start Google Meet meeting* (with the real logo) invites the student for the chosen length, unless an invitation is already open, and then opens their meeting in the Zoom or Meet app (or the browser).
3. **From the list:** in the Students list, a student with a link shows the meeting app's logo. Tapping it starts their class for 60 minutes in the same way. The rest of the row still opens the student. Archived students and students with no link get no logo.
4. **Half-done start:** if the invitation can't be sent, the meeting still opens and the Muallim is told the student wasn't invited, and why.
5. **Privacy:** the Muallim's student list and student view say only which app (`meeting_provider`), never the link. Parents and students never see `meeting_provider`.
6. *Send invitation* without opening the meeting stays available.

**Out of scope:** creating Zoom or Meet meetings through their APIs (the Muallim pastes the student's link once); recording.

### MU-077 — Join the class inside the app
**Epic:** E1 · **Phase:** Later (optional) · **Role:** Muallim (also Student, Parent) · **Priority:** Should

**Story:** As a Muallim, I want *Start meeting* to open the class inside Muallim rather than switching to another app, with one tap to come back.

**Business value:** The Muallim stays in one app during class, and coming back to record the lesson is one tap.

**Acceptance criteria**
1. *Start Zoom/Google Meet meeting*, the list's logo button and the family's *Join class* open the meeting in an in-app browser: Safari View Controller on iPhone, or a Custom Tab in Muallim's own task on Android. *Done* or Back returns to Muallim.
2. **Zoom:** a meeting link (`…zoom.us/j/<id>?pwd=…`) opens Zoom's join-from-browser page (`…/wc/join/<id>?pwd=…`), so the class runs in the panel instead of the Zoom app. Personal links open as they are.
3. **Google Meet:** the link opens as it is.
4. If no in-app browser is available, the link opens the usual way (the Zoom or Meet app, or the phone's browser).
5. Works in Expo Go; no new native module.

**Limits:** Google offers no way to embed Meet in another app, so Meet runs as its mobile web page, and a phone may still offer its Meet app. Zoom in a phone browser has fewer features than the Zoom app. A meeting truly built into the app would need an embeddable video service (e.g. Jitsi) and a custom build; that is a later story.

**Out of scope:** embedding Zoom's Meeting SDK; switching video services.
