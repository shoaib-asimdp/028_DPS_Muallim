# Testing Strategy

Principle: **a test result is only reported if it was actually executed**, with the command and output summary recorded in the story report and phase report.

Tests are traced to user stories: each story in [../product/USER-STORIES.md](../product/USER-STORIES.md) names the test IDs below that it must make pass. A story cannot be committed with failing required tests ([DEVELOPMENT-WORKFLOW.md §4](DEVELOPMENT-WORKFLOW.md#4-testing-gate)).

## 1. Tooling

| Layer | Tool | Notes |
|---|---|---|
| Backend unit/API | **pytest**, FastAPI `TestClient` (via `httpx2`) | Installed with `pip install -e ".[dev]"` (MU-002). |
| Backend DB | pytest against a **real PostgreSQL 16** test database (Docker, host port 5434, DB `muallim_test`) | No SQLite: we rely on partial indexes, enums, CHECKs, `lower()` unique indexes. |
| Migrations | `alembic upgrade head` → `downgrade base` → `upgrade head` on an empty DB | |
| Lint/type | `ruff`, `mypy` (backend, lenient start); `tsc --noEmit`, `expo lint` (mobile) | |
| Mobile unit/component | **Jest** (`jest-expo` preset) + **React Native Testing Library** | Install with `npx expo install` to get SDK-58-compatible versions. |
| Mobile API mocking | Mock the API client module (or MSW if needed later) | |
| End-to-end | **Maestro** flows against an Expo development build | Used where an emulator/device is available. Otherwise a manual device checklist, reported as *manual*, never as automated. Flows live in `mobile/e2e/`. |
| Manual / device | Expo dev build on one Android + one iOS device per phase | Checklist in each phase report. |
| CI | GitHub Actions (once a repo exists): backend job with Postgres service; mobile job with Jest + tsc | |

## 2. Backend test layout and fixtures

```
backend/tests/
  conftest.py      # muallim_test only (name must end in _test); migrations applied once; transactional sessions
  factories.py     # (from MU-004) make_muallim(), make_parent(), make_student(with_login=True), link(...), ...
  unit/            # pure logic: settings, error envelope, security helpers, portion validation, transitions
  integration/     # real PostgreSQL + TestClient: app startup, health, DB/session lifecycle, migrations,
                   # Docker Compose config, then endpoints, constraints, auth, permissions, isolation
```

Fixtures provide ready-made authenticated clients: `muallim_client`, `parent_client` (linked to `child_a`), `other_parent_client` (linked to `child_b`), `student_a_client`, `student_b_client`.

## 3. Database relationship & constraint tests

| # | Test | Expected |
|---|---|---|
| D1 | Insert second user with role `muallim` | `IntegrityError` (single-Muallim index) |
| D2 | Duplicate `login_id` differing only by case | `IntegrityError` |
| D3 | Two students sharing one `user_id` | `IntegrityError` |
| D4 | Duplicate parent-student link | `IntegrityError` |
| D5 | Parent with two children; child with two parents | Both allowed, relationships load correctly |
| D6 | Delete a student that has progress entries | Blocked (FK RESTRICT) |
| D7 | `quality_rating` = 0 or 6 | CHECK violation |
| D8 | Homework `due_on < assigned_on` | CHECK violation |
| D9 | Two attendance rows same student/date | `IntegrityError` |
| D10 | `voided_at` set without `void_reason` | CHECK violation |
| D11 | Portion with no structured fields and no text | CHECK violation |
| D12 | Mistake `status=corrected` without `corrected_on` | CHECK violation |
| D13 | Migrations upgrade/downgrade/upgrade on empty DB | Succeeds; 114 surahs seeded |
| D14 | Revision `status=done` without `completed_on`, or `completed_on` on a revision that is not done | CHECK violation |

## 4. Authentication tests

| # | Test | Expected |
|---|---|---|
| A1 | Login with correct credentials | 200, tokens + user role |
| A2 | Wrong password / unknown login ID | 401 `INVALID_CREDENTIALS`, identical message |
| A3 | 5 failed attempts then correct password | 423 `ACCOUNT_LOCKED` |
| A4 | No token / malformed / wrong signature / `alg=none` | 401 |
| A5 | Expired access token | 401 `TOKEN_EXPIRED` |
| A6 | Refresh token used as access token | 401 |
| A7 | Refresh rotates; old refresh token reused | 401 and all sessions revoked |
| A8 | Deactivated user with a still-valid token | 401 |
| A9 | Token after password reset (`token_version` bumped) | 401 |
| A10 | `must_change_password` user calls `/students` | 403 `PASSWORD_CHANGE_REQUIRED`; `/auth/change-password` works |
| A11 | Password hash never returned in any response | Assert on all user-returning endpoints |
| A12 | App start in `prod` without `JWT_SECRET` | Startup fails |

Status: A1, A2, A4, A5, A6, A8 and A11 are automated in `backend/tests/integration/test_auth.py` (MU-005). A9 is covered as a `token_version` mismatch (and by logout-everywhere in MU-006) and gets its full test when password reset arrives. A12 is in `tests/unit/test_config.py`. A7, logout and refresh edge cases are in `test_auth_refresh.py` (MU-006). A10 is in `test_change_password.py` (MU-007), using a probe route until `/students` exists, plus a test that every authenticated route except the three allowed ones applies `require_password_changed`. A3, lock expiry and the change-password counter are in `test_lockout.py` (MU-051). Route-listing tests use `tests/routes.py`, because FastAPI 0.166 does not flatten included routers into `app.routes`.

Mobile (`mobile/tests/auth.test.tsx`): login form validation, sign-in per role into its home, tokens stored only in SecureStore, server 401, 422 and network errors shown, failed secure storage does not sign in, and session restore on start (valid token, expired token refreshed, rejected token removed, offline keeps tokens). N6 is `mobile/tests/authSession.test.ts` (MU-006); sign-out tests are in `auth.test.tsx`. `changePassword.test.tsx` (MU-007) covers the form rules, the forced change after sign-in, role areas staying closed, server field errors, and the voluntary change. Shared fake-backend helpers live in `tests/appHarness.ts`.

MU-051 status:
- **Backend:**
  - `test_students.py`: V1–V3, V10, D3, D6, PC2, PC4, PC7, S2, S3 and S6 for students, archive rules and before/after audit.
  - `test_subjects.py`: D13, duplicate names (409), deactivation and reorder.
  - `test_permission_matrix.py`: the §5 route-discovering matrix, plus P1.
- **Mobile:**
  - `roleTabs.test.tsx`: N2 tab labels per role, N3, Profile and More, the cache emptied on sign-out (checked to fail without the clearing), and the lockout message.
  - `students.test.tsx`: list, search, filter, load more, create, server errors, detail, archive, restore and edit.
  - `subjects.test.tsx`: add, duplicate, reorder, rename and deactivate.
  - `helpers.test.ts`: dates, the student form and `t()` placeholders.

MU-052 status:
- **Backend:**
  - `test_family_accounts.py`: P2, D3–D5, PC6, A8, A9, S5, reset ending sessions, the Muallim refused, duplicate login IDs (409), non-parent links (422), `/auth/me` children, and audit rows without passwords.
  - It also runs the end-to-end flow through the API: a temporary password, the forced change, then reading the linked child.
  - `tests/unit/test_temporary_password.py`: the generated passwords meet the policy and are random.
- **Mobile:**
  - `familyAccounts.test.tsx`: Parents list, create (password shown once), validation, conflict, reset and switch off/on with confirmation, link and unlink, create student login.
  - The same file also covers N10, the parent switcher remembered per parent (checked to fail without the owner check), and the student profile.

MU-053 status:
- **Backend:**
  - `test_progress.py`: D7, D10, D11 and the other progress CHECKs straight against the database; V4 (each portion rule), V5, V10 (before/after audit); PC1–PC3, PC7, S1, S2, S5.
  - It also covers edit and void rules (no edits after a void, no second void, no delete), the summary (30-day window, voided excluded, teaching order) and the Muallim-only audit trail.
  - `tests/unit/test_progress_rules.py`: the audit diff.
- **Mobile:**
  - `progress.test.tsx`:
    - recording through the surah picker;
    - client and server field errors;
    - measuring Qaida by lesson number;
    - the entry screen with Arabic in `ArabicText` (right-to-left, Naskh font; checked to fail with the direction forced left-to-right);
    - edit, void with a required reason (checked to fail without the guard), and voided entries shown only on request;
    - the parent Progress tab with subject filter;
    - the student summary and month-grouped history.
  - `helpers.test.ts`: portion formatting, stars, month grouping, the lesson form, default measure per subject kind, Arabic detection and `tOr`.

MU-054 status:
- **Backend:** `test_attendance.py`:
  - D9 straight against the database; V9 for attendance (unknown, repeated, archived student, future day) and for bulk lessons (each row named, nothing saved, no audit rows);
  - idempotent marking (no audit rows for unchanged marks; before and after on change); archived students leave the class list unless already marked that day;
  - PC and S isolation for a student's attendance; class attendance is Muallim only; summary counts, rate and month bounds.
  - Mutation-checked: skipping the row checks in `mark_day` or in the bulk route makes the V9 tests fail.
- **Mobile:**
  - `attendance.test.tsx`:
    - Today attendance: All present, per-student marks, the PUT body (existing remarks kept), the saved message, row errors from the server, and moving between days (never into the future);
    - Today lessons: absent students left out (checked to fail without the filter), per-student checks, server row errors on the right student, Qaida by lesson number;
    - the parent Attendance tab (letters, accessible day labels, counts, rate, remarks, previous month) and the Muallim's student section and month screen.
  - `helpers.test.ts`: date arithmetic, the Monday-first month grid, blank-row skipping, and mapping row errors back to students.

MU-055 status:
- **Backend:** `test_homework.py`:
  - D8 and the other homework CHECKs straight against the database, plus the partial index;
  - assign (date, title, subject and archived-student rules) and multi-assign all-or-nothing (unknown or repeated student; nothing written, no audit rows);
  - review rules (409 on reopen, checked to fail without the guard; 422 for early review fields, rated excused, review dates), edits, void;
  - PC1–PC3, S1, S2, S5; Muallim-only writes and due list; status filter; due list (overdue and today, reviewed, voided and archived left out).
- **Mobile:**
  - `homework.test.tsx`:
    - assign from the student screen (POST body) and client checks;
    - review with status, rating and remarks; excused sends no rating (checked to fail without the rule); void needs a reason;
    - the due screen from More; multi-assign with server row errors on the right student;
    - the parent tab (to-do earliest first, checked to fail without sorting; overdue and due today in words; reviews) and the student empty state.
  - `helpers.test.ts`: due state and text, sorting, the homework form and review checks.

MU-056 status:
- **Backend:**
  - `test_mistakes.py`:
    - D12 and the other CHECKs straight against the database;
    - V8: a failing status update keeps no check;
    - status from checks with recurrence and a backdated check; check dates;
    - the cross-student and voided lesson link (checked to fail without the student check);
    - edit never changes the status; noticed date not after the first check; void; history; PC1–PC3, PC7, S1, S2, S5; filters.
  - `tests/unit/test_mistake_status.py`: latest by date, then entry order.
    - Checked to fail with entry order alone and with date alone.
    - The integration tests can't tell these apart, because their requests share one transaction and so one `now()`.
- **Mobile:**
  - `mistakes.test.tsx`:
    - recording from the student screen (POST body), client checks;
    - recording from a lesson, linked and prefilled (checked to fail without the prefill);
    - adding checks (date rule, status, check list, history), void;
    - the parent screen from Home (sections, location, status in words, checks on request) and the student empty state.
  - `helpers.test.ts`: the mistake form with an optional location, check validation, headings.

MU-057 status:
- **Backend:**
  - `test_revision.py`:
    - D14 and the other CHECKs straight against the database, and the unique reschedule link;
    - a week scheduled in one batch; one bad item schedules nothing (named `items.<n>.<field>`, no audit rows);
    - results: done with day and rating, missed only once its day has come, no rating unless done, never back to pending (409), corrections;
    - reschedule keeps the missed original and links both ways; a future item is cancelled; done or already-moved → 409; a failure mid-way changes nothing;
    - history; the due list across students (archived students left out); PC1–PC3, PC7, S1, S2, S5; filters and order.
  - `tests/unit/test_revision_rules.py`: the result rules.
  - Mutation-checked: dropping the rescheduled-result lock, the student filter (PC3) or the missed-day rule makes tests fail.
- **Mobile:**
  - `revision.test.tsx`:
    - scheduling from the student screen (POST body) and *Spread pages over days* with the preview and checks;
    - recording done with a rating; refusing missed for an upcoming day; rescheduling with links both ways;
    - *Revision due* from More; the parent screen from Home (by date, overdue in words, recent results with rating and *Moved to*); the student empty state.
    - Mutation-checked: the planner's extra-page rule, the client missed-day rule, and hiding *Correct result* after a move.
  - `helpers.test.ts`: the page planner, plan checks, revision state, grouping by date, result and reschedule checks.

MU-058 status:
- **Backend:**
  - `test_notifications.py`:
    - each event and its recipients (lesson incl. Today bulk, homework one/several and first review only, major mistakes and corrections, absence once and parents only, revision once per batch to the student);
    - unlinked parents, the Muallim, inactive accounts and archived students get nothing; no private notes in the text;
    - a failed save leaves no notification; voiding withdraws them;
    - unread count, mark one (idempotent), mark all (only your own), S4 for every other user, 401 signed out.
  - `tests/unit/test_notification_text.py`: portion text as the app writes it, clipping and dates.
  - The permission matrix treats the two notification writes as self-service.
  - Mutation-checked: dropping the link filter on recipients, the recipient filter on mark-read (S4), the absent-once rule, the first-review rule or withdrawal on void makes tests fail.
- **Mobile:**
  - `notifications.test.tsx`:
    - the parent's Alerts tab shows the unread count (drawn in the label, with the count in its accessibility label) and lists notifications with *New*;
    - opening one marks it read, switches to that child and lands on their Lessons;
    - *Mark all as read*; the empty state; the student's header *Alerts (n)* leading to Homework, with the count going down; the Muallim makes no notification requests.
  - Mutation-checked: the child switch, mark-read on open and the header count.
  - `helpers.test.ts`: the badge text and where each kind opens.

MU-059 status:
- **Backend** `test_dashboard.py`:
  - Muallim counts against fixtures (students, register, homework and revision today/overdue, open and major mistakes); archived students drop out.
  - Recent work: repeats merged, limited to 8, no account events.
  - Parent: first child by default, newest lessons, homework by due date, no voided records or private fields; PC5 (unlinked child and a parent with no children → 404); an archived child still shows.
  - Student: self only, another `student_id` → 404; 401 signed out.
  - Mutation-checked: leaving archived students in, showing voided lessons, merging lines for different students, and skipping the access check each make tests fail.
- **Mobile** `dashboard.test.tsx`:
  - Muallim tiles with attention in words, recent work lines; tiles and lines open their screens; error with retry and the empty state.
  - Parent: asks for the chosen child and again after switching; tiles and lists; a tile opens its tab; no request without children.
  - Student: own dashboard without `student_id`; attendance is not a link.
  - Any saved change marks dashboards stale (query client).
  - `helpers.test.ts`: overdue text, times, activity lines.
  - Mutation-checked: the stale-on-save hook, the parent's `student_id`, the attendance link and the overdue wording.

MU-060 status:
- **Backend** `test_reports.py`:
  - A student's figures against fixtures: lessons by type and subject with averages and outcomes, homework rates, mistakes noticed/corrected/still open, attendance, revision with a moved item. Records outside the period, voided ones and another student's don't count.
  - Empty periods give `null` rates; the default period is this month; bad ranges → 422 on both routes.
  - PC2/S2: parents and students get the same figures as the Muallim for their own scope; other children → 404; 401 signed out.
  - Class report: one row per current student, archived ones dropped; P3 (parent, student → 403).
  - Mutation-checked: counting voided lessons, counting moved revision as missed, a zero-denominator percentage, keeping archived students, skipping the access check, and ignoring the corrected-on date each make tests fail.
- **Mobile** `reports.test.tsx`:
  - Class report: figures per row, *Needs attention* with reasons in words, the count; changing the period changes the request; a row opens the student's report; empty and error with retry.
  - A parent opens the chosen child's report from Home; a student opens their own; dashes where nothing counted.
  - `helpers.test.ts`: periods (including across the year end), percentage and rating text, attention thresholds, row summaries.
  - Mutation-checked: the attendance threshold, *No lessons* for paused students, subject lines for a single subject, and marking reports stale after a save.

MU-061 status:
- **Backend:**
  - `test_read_scope.py`:
    - every GET route is discovered and must be classified;
    - Muallim-only reads → 403 for parents and students;
    - every read needs sign-in (401);
    - every student-scoped read, including item routes, is 200 for the linked parent and the student, and 404 for an unlinked parent and for another child.
  - `test_privacy.py`:
    - the export holds only that student's data, nothing secret, owner-only, never overwrites;
    - export to standard output keeps the summary off the JSON; an unwritable path fails cleanly;
    - a wrong name deletes nothing;
    - deletion removes every row, account and audit entry about the student (no name left in the audit or notification text), leaves the other child and the Muallim untouched, and stops old sign-ins;
    - a parent with another child is kept;
    - no HTTP delete route.
  - Live run in Docker against the test database: export to standard output (owner-only file), a wrong name refused, deletion removed only that student; the image sends no `server` header.
  - `tests/unit/test_security_headers.py`: headers on 404/401/422/500, HSTS and hidden docs when deployed, a docs page without CSP in development, and the access-log query filter.
  - Mutation-checked:
    - keeping sign-in audit rows of deleted accounts, deleting parents who have other children, exporting `recorded_by`;
    - accepting any confirmation, writing the export over an existing file or world-readable;
    - dropping `Cache-Control`, keeping query strings in the access log, and skipping the access check on homework reads.

MU-062 status:
- **Backend:**
  - `tests/unit/test_rate_limit.py`: the limit and the wait time, the sliding window (blocked attempts do not extend it), addresses counted separately, 0 = no limit, bounded memory.
  - `tests/integration/test_login_rate_limit.py`: 429 `RATE_LIMITED` with `Retry-After` across different login IDs from one address; another address is not affected.
  - Mutation-checked: no check in the sign-in route, one key for every address, counting blocked attempts, a wrong window.
- **Deployment:**
  - Shellcheck is clean on the backup and restore scripts.
  - The production stack and a backup → restore round trip were run locally; the record is in `DEPLOYMENT.md` §8.
  - The check on a real server is still to do.

MU-048 status:
- **Mobile:**
  - `tests/appConfig.test.ts`: name and store ID per variant, shared settings kept from `app.json`, no special encryption, unknown variant or mismatched `EXPO_PUBLIC_ENV` refused.
  - The same `tests/appConfig.test.ts` checks that build and start-up accept and refuse the same API addresses.
  - Mutation-checked: allowing `http`, and one name for every variant.
- **Build checks:**
  - `expo-doctor`: 20/20 passed.
  - `expo prebuild` in a throwaway copy: IDs, iOS encryption flag and HTTPS-only setting, Android permissions.
  - The production JavaScript bundle holds the API address and no private backend values.
  - The record is in `MOBILE-BUILDS.md` §7.
- **To do:** cloud builds and the phone check of `MOBILE-BUILDS.md` §5 on one Android phone and one iPhone. They need the owner's accounts and the production server.

MU-063 status:
- **Mobile:** `tests/privacyLink.test.tsx`:
  - the privacy URL comes from the API address;
  - the link opens it from the sign-in screen and from the Muallim, parent and student account sections;
  - nothing happens when no browser can open it.
  - Mutation-checked: no link in the account sections, and a wrong URL.
- **Deployment:** the page, its headers, escaping, the required settings and log rotation were checked on the local production stack (`DEPLOYMENT.md` §8).

MU-064 status:
- **Backend:** `test_attendance.py`:
  - the same lessons sent twice are recorded once, with one audit entry each;
  - a resend can add new lessons next to saved ones;
  - an id used for another student, or twice in one request, is refused.
  - Mutation-checked: no replay, and no student check.
- **Mobile:** `tests/offline.test.tsx`:
  - outbox rules: one attendance save per day, lessons in order, which errors stop and which are refusals; phone copies used only without an answer;
  - attendance kept offline and sent exactly once on reconnecting;
  - lessons resent with the same ids;
  - a refused save shown with its reason and discarded;
  - the saved class list used for an unseen day;
  - waiting marks shown over the server's;
  - opening offline as the last account and checking it on reconnecting, and sign-in still asked for with no remembered account;
  - the sign-out warning, and all offline data removed;
  - another account's data never shown.
  - Mutation-checked (each caught): no send on reconnecting, new ids on resend, waiting marks not shown, no offline start, sign-out keeping data, attendance not replaced, 5xx treated as a refusal.
  - Not caught: removing the per-account check on the in-memory list. The next account's own list replaces it before a test can look, so it only guards against a moment's flash.
- **Build:** `expo export` for Android and iOS; `expo-doctor` 20/20.
- **Not done:** a run on a real phone in aeroplane mode (part of the `MOBILE-BUILDS.md` §5 check).

## 5. Role-based permission tests (matrix)

A single parametrised test iterates over **every write route** (discovered from `app.routes` so new routes cannot be forgotten) × {parent, student} and asserts **403**. A companion test asserts the route table has no write route missing from the matrix.

Additional cases:
- P1 Muallim can perform every write.
- P2 Parent/student cannot create parent accounts, links, subjects, reset passwords, read audit logs (403).
- P3 Muallim-only list endpoints (`/parents`, `/attendance?date=`, `/reports/class`, `/homework/due`) return 403 for parent/student.

## 6. Parent-child access restriction tests

| # | Test | Expected |
|---|---|---|
| PC1 | Parent reads linked child's progress/homework/mistakes/revisions/attendance/report | 200 |
| PC2 | Parent reads same resources for an **unlinked** student | **404** for every resource type |
| PC3 | Parent fetches `child_b`'s homework item via **`child_a`'s** URL (`/students/A/homework/{id_of_B}`) | 404 |
| PC4 | `GET /students` as parent | Only linked children |
| PC5 | Parent dashboard with `student_id` of unlinked child | 404 |
| PC6 | After Muallim unlinks parent, previously allowed reads | 404 |
| PC7 | Parent response bodies never contain `muallim_notes`, voided records, `recorded_by` | Asserted via schema/key checks |

## 7. Student data isolation tests

| # | Test | Expected |
|---|---|---|
| S1 | Student reads own data | 200 |
| S2 | Student reads any other student's data (every resource) | 404 |
| S3 | `GET /students` as student | Exactly one item: self |
| S4 | Student reads another user's notification / marks it read | 404 |
| S5 | Student cannot see voided entries or private notes | Asserted |
| S6 | Student with archived status still reads own history | 200 |

## 8. API validation tests

- V1 Unknown body field → 422.
- V2 Missing required field / wrong type / bad enum → 422 with `details[].field`.
- V3 String over max length → 422.
- V4 `ayah_to` greater than surah's ayah count; `surah_to < surah_from` → 422.
- V5 `limit=0` / `limit=101` → 422.
- V6 Malformed UUID in path → 422; valid but nonexistent UUID → 404.
- V7 All error responses match the error envelope schema and contain `request_id`; no stack traces.
- V8 Correction added → mistake status/corrected_on updated in same transaction; failure rolls both back.
- V9 Bulk attendance with one invalid row → nothing written.
- V10 Every Muallim write creates exactly one audit row; voids keep the original row.

## 9. Mobile tests

| # | Area | Test |
|---|---|---|
| N1 | Navigation | Signed-out user lands on `login`; deep link to protected route redirects to login |
| N2 | Navigation | Muallim/parent/student each land on their own tab set, with correct tab labels |
| N3 | Navigation | Parent navigating to a Muallim route (deep link) is redirected to parent home |
| N4 | Navigation | `must_change_password` routes to change-password screen |
| N5 | Auth | Token stored via SecureStore mock; logout clears it and resets navigation |
| N6 | Auth | 401 `TOKEN_EXPIRED` triggers one refresh + retry; refresh failure signs out |
| N7 | Forms | zod errors and server 422 `details` render under the right fields |
| N8 | UI states | List screens render loading, empty, error (retry), and data states |
| N9 | Role UI | Write buttons absent for parent/student |
| N10 | Parent | Child switcher changes the data queries |

Navigation tests use Expo Router's testing utilities: `renderRouter` from `expo-router/testing-library` (verified on SDK 58 in MU-003) renders the real `src/app` tree, with the root layout overridden to inject a session.

**Mobile test layout and conventions (MU-003)**

```
mobile/tests/
  setup.ts                 # Jest setup: safe-area mock
  navigation.test.tsx      # route tree, role guards (N1 and N3 with a test session), not-found, root error boundary
  components.test.tsx      # design-system components: variants, loading/disabled, a11y roles
  theme.test.ts            # tokens + WCAG AA contrast of text/background pairs
  config.test.ts           # EXPO_PUBLIC_* parsing and validation
  apiClient.test.ts        # JSON client, error envelope to ApiError, network/timeout/cancel
  secureStorage.test.ts    # SecureStore wrapper against an in-memory native mock
  i18n.test.ts
```

- Tests live in `mobile/tests/`, never in `src/app/` (every file there becomes a route).
- React Native Testing Library v14: `render`, `rerender` and `unmount` are async (`await render(...)`); use `userEvent` for interactions.
- Native modules are mocked at the module boundary (`jest.mock('expo-secure-store', ...)`); the API client is tested with an injected `fetch`.
- Run with `npm test`; type check `npm run typecheck`; lint `npm run lint`.

## 10. Test plan per module

| Module | Unit | Integration (API + DB / screen) | E2E (critical flow) | Security-sensitive checks |
|---|---|---|---|---|
| Authentication | hashing, JWT, password policy, lockout timing | A1–A12 | log in per role; forced password change | token tampering, reuse detection, lockout |
| Navigation | role → route-group selection | N1–N4 | each role lands on own tabs | deep link into another role's routes |
| Students & accounts | schema validation, login ID format | D1–D6, create/edit/archive, link/unlink, reset | Muallim creates student + parent, links them | PC4, PC6, S3; only Muallim can create/link/reset |
| Subjects & reference data | surah seed integrity (114 surahs, 6236 ayahs) | CRUD, duplicate name | add custom subject | writes Muallim only |
| Learning progress (Qur'an & Arabic) | portion validator (ayah ≤ surah length, page 1–604, ordered ranges, book lesson) | create/list/edit/void, bulk Today, audit | record sabaq, parent sees it | PC1–PC3, PC7, S1–S2, S5 |
| Attendance | summary/percentage | bulk upsert, uniqueness (D9), V9 | mark class attendance | PC/S isolation |
| Homework | date and status transitions | assign, review, void, due list (D8) | assign → review → parent sees status | PC3 cross-student lookup |
| Mistakes & corrections | status derivation from result | record, correction history, V8 rollback (D12) | record mistake → mark corrected | cross-student progress link rejected |
| Revision | transitions, reschedule | schedule, record result, due list | schedule week, student sees it | PC/S isolation |
| Notifications | recipient selection, templates | created in same transaction, rollback | parent opens notification | only linked parents/student receive; S4 |
| Dashboards | stat tile rendering | counts match fixtures | dashboards load per role | PC5; student cannot pass other `student_id` |
| Reports | percentages incl. zero denominators | figures match fixtures | monthly report | PC2/S2; P3 for class report |
| Deployment & ops | — | container smoke test, backup restore | app against staging | DB not published, HTTPS, Swagger off |

## 11. Security-sensitive scenarios (must never regress)

1. Parent requests an unlinked child's data through **any** resource route → 404 (PC2).
2. Parent uses a valid record ID belonging to another child under their own child's URL → 404 (PC3).
3. Parent loses access immediately after being unlinked (PC6).
4. Student requests another student's data or notifications → 404 (S2, S4).
5. Parent/student calls any write route → 403; checked by the route-discovering matrix so new routes cannot be missed (§5).
6. Private notes, voided records and `recorded_by` never appear in parent/student responses (PC7, S5).
7. Expired, tampered, `alg=none`, refresh-as-access, revoked-version tokens rejected (A4–A9).
8. Deactivated or password-reset accounts lose existing sessions (A8, A9).
9. Brute-force lockout works and errors don't reveal whether a login ID exists (A2, A3).
10. Notifications are delivered only to linked parents and the student's own login (MU-039).
11. Error responses never include stack traces, SQL or secrets (V7).
12. A second Muallim can never be created (D1).

## 12. Test levels per story

| Level | Scope | Required when |
|---|---|---|
| Unit | Pure functions, validators, components in isolation | Every story with code |
| Integration | API + real test DB; screen + navigation + mocked API | Every story touching an endpoint or screen flow |
| End-to-end | Real app build against a running backend | Stories marked with E2E tests, at least the critical flows: login per role, record progress, parent views child |
| Regression | Full backend + mobile suites | Before every PR merge into `develop` and at phase completion |

## 13. Definition of done per phase

1. All new endpoints covered by permission matrix + isolation tests.
2. `pytest`, `ruff`, `tsc --noEmit`, `jest`, `expo lint` executed; actual output summarised in the phase report.
3. Migrations verified up/down.
4. Manual device checklist for new screens completed (or explicitly listed as not done).
