# Roles, Authentication and Authorization

## 1. Accounts

| Role | Created by | Login |
|---|---|---|
| Muallim | Server CLI (`create-muallim`) once, at deployment. Database allows only one. | login ID + password |
| Parent | Muallim, in the app | login ID (e.g. phone number) + temporary password |
| Student | Muallim, optionally (a student record can exist without a login) | login ID + temporary password |

- No public sign-up endpoint exists.
- New parent/student accounts have `must_change_password = true`; until changed, every endpoint except `/auth/me`, `/auth/change-password`, `/auth/logout` returns `403 PASSWORD_CHANGE_REQUIRED`.
- The Muallim can reset a parent/student password (issues new temporary password, bumps `token_version`).
- The Muallim can deactivate a parent/student account (`is_active = false`) which blocks login and invalidates tokens on next request.

## 2. Authentication

| Item | Rule |
|---|---|
| Password hashing | bcrypt, cost 12. Password 10–72 bytes. |
| Access token | JWT HS256, **15 min**. Claims: `sub` (user id), `role`, `tv` (token_version), `type: "access"`, `iat`, `exp`, `jti`. |
| Refresh token | Opaque random 256-bit string, **30 days**, stored hashed (`refresh_tokens`), **rotated on every use**. Reuse of a rotated token → revoke all sessions for that user. |
| Mobile storage | Both tokens in `expo-secure-store` (Keychain / Keystore). Never AsyncStorage, never logs. |
| Per-request checks | Signature, `exp`, `type == access`, user exists, `is_active`, `tv == users.token_version`. Role is re-read from DB, not trusted from the token. |
| Brute force | 5 failed logins → `locked_until = now + 15 min` (HTTP 423). Login error message is the same for unknown user and wrong password. |
| Logout | Revokes the presented refresh token. "Log out everywhere" bumps `token_version`. |
| Transport | HTTPS only in production (Caddy). |
| Secret | `JWT_SECRET` from environment, ≥ 32 bytes; app refuses to start in prod without it. |

## 3. Authorization model

Two FastAPI dependencies implement everything:

```python
require_muallim(user)                       # 403 FORBIDDEN unless user.role == muallim
get_accessible_student(student_id, user)    # returns Student or raises 404 NOT_FOUND
    muallim -> any student
    parent  -> only if (user.id, student_id) in parent_student_links
    student -> only if students.user_id == user.id
```

Rules:
1. **Every** route that takes a `student_id`, or a record that belongs to a student, resolves the student through `get_accessible_student` first. Record lookups are always `WHERE id = :id AND student_id = :student_id`, so a record ID from another student returns 404.
2. **All write endpoints** for official records depend on `require_muallim`. Parents and students have no write access to learning records. The one exception is a linked parent marking homework as seen (`POST /students/{id}/homework/{id}/seen`, MU-065). It sets only `seen_at`/`seen_by`, keeps the first time and is audited; students and the Muallim get 403.
3. Inaccessible resources return **404**, not 403, so a parent cannot probe which student IDs exist. Calling a Muallim-only route as parent/student returns **403** (the route's existence is not secret).
4. List endpoints are scoped server-side: `GET /students` returns all for Muallim, linked children for a parent, self for a student. No client-supplied filter can widen the scope.
5. Responses for parent/student use `*Public` schemas that omit `muallim_notes`, `recorded_by`, void details and audit data.
6. Voided records are hidden from parents/students entirely.
7. Notifications: a user only ever sees `notifications WHERE recipient_user_id = me`.
8. Archived (`left`) students remain visible to linked parents/the student read-only (history), but receive no new notifications.
9. Push devices (MU-065): anyone signed in registers or removes **their own** phone (`PUT /devices`, `POST /devices/remove`). Removing someone else's token does nothing. Registering a token already on file moves it to the caller, since the phone has changed hands. A user's phones are removed when all their sessions end.

## 4. Permission matrix

Legend: **RW** read+write · **R** read · **R(own)** student's own data · **R(child)** linked children only · — no access

| Resource / action | Muallim | Parent | Student |
|---|---|---|---|
| Own profile (`/auth/me`), change own password | RW | RW | RW |
| Students: create / edit / archive | RW | — | — |
| Students: view | R (all) | R(child) | R(own) |
| Muallim private notes | RW | — | — |
| Parent accounts: create / edit / deactivate / reset password | RW | — | — |
| Student login accounts: create / reset password | RW | — | — |
| Parent ↔ student links | RW | R(child) — own links only | — |
| Subjects | RW | R | R |
| Books (MU-070): add as PDF or link, rename, archive | RW (archived listed on request) | R (active; an old lesson's book even if archived) | R (same) |
| Progress entries (lessons) | RW + void | R(child) | R(own) |
| Homework | RW + void | R(child) + mark seen | R(own) |
| Mistakes | RW + void | R(child) | R(own) |
| Correction history | RW (append) | R(child) | R(own) |
| Revision schedule | RW | R(child) | R(own) |
| Attendance | RW | R(child) | R(own) |
| Reports | R (any student, class-wide) | R(child) summary | R(own) summary |
| Dashboard | Muallim dashboard | Parent dashboard | Student dashboard |
| Online class link (MU-069) | RW | R(child) only while invited + join | R(own) only while invited + join |
| Notifications | R own + mark read | R own + mark read | R own + mark read |
| Phone notifications (own devices) | — (not offered in the app) | RW own | RW own |
| Audit log | R | — | — |

## 5. Mobile-side guards (UX only)

- Root layout mounts only the route group for the signed-in role; deep links to other groups redirect to that role's home.
- Write buttons are not rendered for parent/student.
- These guards are **not security**; the API enforces all of the above independently.

## 6. Required permission tests

See [development/TESTING-STRATEGY.md](development/TESTING-STRATEGY.md) §5–7. Every endpoint is covered by a parametrised matrix test: (endpoint × role × own/other student) → expected status.

## 7. Business rules: enforcement and tests

| Rule (PROJECT-OVERVIEW §6) | Backend enforcement | Tests (development/TESTING-STRATEGY.md) |
|---|---|---|
| BR1 One Muallim | `uq_users_single_muallim`; no HTTP route creates a Muallim | D1, MU-004 CLI test |
| BR2 Parent ↔ several children | `parent_student_links` (composite PK) | D4, D5 |
| BR3 One login ↔ one student profile | `students.user_id` UNIQUE; service checks target role | D3 |
| BR4 Parent sees linked children only | `get_accessible_student`, scoped list queries, record lookups by `id AND student_id` | PC1–PC7 |
| BR5 Student sees own data only | same dependency | S1–S6 |
| BR6 Only Muallim modifies progress, homework evaluations, mistake evaluations | `require_muallim` on every write route; route-discovering matrix test | §5 matrix, P1–P3 |
| BR7 History preserved | No delete routes for learning records; void + reason; `audit_logs`; FK `RESTRICT` | D6, D10, V10 |
| BR8 Minimal personal data | Schema has no DOB/email/photo; `extra="forbid"` | V1, schema snapshot test |

