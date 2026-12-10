# API Design

REST + JSON over HTTPS · FastAPI · base path **`/api/v1`** · OpenAPI at `/api/v1/openapi.json` (Swagger UI disabled in production).

## 1. Conventions

| Topic | Rule |
|---|---|
| Naming | Plural nouns, `snake_case` JSON fields, kebab-free paths. |
| IDs | UUID strings. |
| Dates | `YYYY-MM-DD` for calendar dates; ISO-8601 UTC (`2026-12-09T10:00:00Z`) for timestamps. |
| Auth | `Authorization: Bearer <access_token>` on every endpoint except `/auth/login`, `/auth/refresh`, `/health`. |
| Pagination | `?limit=20&offset=0` (limit 1–100). Response: `{ "items": [...], "total": 123, "limit": 20, "offset": 0 }`. |
| Filtering | Explicit query params only (e.g. `from`, `to`, `status`, `subject_id`). Unknown params ignored; unknown **body** fields rejected (422). |
| Sorting | Fixed sensible default per list (newest first); `?sort=` only where needed. |
| Writes | `POST` create (201 + body), `PATCH` partial update (200), `POST …/void` for voiding (200). No `DELETE` for learning records. |
| Errors | Envelope defined in [ARCHITECTURE.md §7.2](ARCHITECTURE.md#72-error-response-format-all-non-2xx). |
| Request ID | `X-Request-ID` accepted/generated and echoed. |
| Versioning | Breaking changes → `/api/v2`. Mobile sends `X-App-Version` for diagnostics. |

Access column: **M** = Muallim only; **S** = scoped via `get_accessible_student` (Muallim any, parent linked child, student self); **A** = any authenticated user (own data).

## 2. Endpoints

### Health & auth
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/health` | public | `{status, db}` |
| POST | `/auth/login` | public | `{login_id, password}` → `{access_token, refresh_token, token_type, expires_in, user}` |
| POST | `/auth/refresh` | public (refresh token) | `{refresh_token}` → new pair (rotation) |
| POST | `/auth/logout` | A | `{refresh_token}`; `?all=true` bumps token_version |
| GET | `/auth/me` | A | `id, role, login_id, full_name, must_change_password`, plus `children` (parent: linked children `{id, full_name, status}`, sorted by name; `null` for other roles) and `student_id` (student: own record; otherwise `null`) (MU-052). The login, refresh and change-password responses carry the same `user` |
| POST | `/auth/change-password` | A | `{current_password, new_password}` |

### Dashboard
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/dashboard` | A | Role-specific payload, told apart by `role`; `?on=` is the caller's today (MU-059). **Muallim:** active/paused students; today's register (expected, marked, by status); homework and revision due today and overdue; open and open-major mistakes (archived students left out); `recent`: up to 8 lines of teaching work from the audit log, repeats for one student and a marked class merged with `count`. **Parent:** `?student_id=` (must be linked, 404 otherwise, PC5; defaults to the first child by name): latest 3 lessons, lessons in the last 30 days, pending/overdue homework with the next 3, open/major mistakes, attendance this month, overdue revision with the next 3; public fields only, no voided records. **Student:** the same for self; another `student_id` → 404. |

### Students
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students` | A (scoped) | `?status=current\|active\|paused\|left\|all&q=&limit=&offset=` — Muallim all (default `current` hides archived); parent children; student self (default `all`) |
| POST | `/students` | M | create record `{full_name, enrolled_on, muallim_notes?}` (MU-051). Creating a login with it (`{create_login: true, login_id, temp_password}`) comes with MU-015 |
| GET | `/students/{student_id}` | S | Muallim schema includes `muallim_notes` |
| PATCH | `/students/{student_id}` | M | incl. archive via `status=left, left_on` |
| POST | `/students/{student_id}/login` | M | `{login_id}` → `{login, temporary_password}` (generated, shown once, `Cache-Control: no-store`). One per student (409); not for archived students (422) |
| GET | `/students/{student_id}/parents` | M | linked parents `{id, full_name, login_id, phone, is_active, relationship}` |
| POST | `/students/{student_id}/parents` | M | `{parent_id, relationship}`; non-parent or switched-off account → 422; already linked → 409 |
| DELETE | `/students/{student_id}/parents/{parent_user_id}` | M | unlink (audited; link rows are not learning records) |

### Parents (accounts)
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/parents` | M | `?q=` (name or login ID) `&active=true\|false&limit=&offset=`; each parent includes linked `children` |
| POST | `/parents` | M | `{full_name, login_id, phone?}` → `{parent, temporary_password}`. The server generates the temporary password (MU-052): returned only here, `Cache-Control: no-store`, only its hash stored |
| GET | `/parents/{user_id}` | M | incl. linked children |
| PATCH | `/parents/{user_id}` | M | `{full_name?, phone?}` (login ID is fixed; switch off with `PATCH /users/{id}`) |
| POST | `/users/{user_id}/reset-password` | M | parent or student users only (Muallim → 422) → `{temporary_password}` (generated, shown once); ends every session of that user |
| PATCH | `/users/{user_id}` | M | `{is_active}`; switching off refuses sign-in and ends every session; parent or student users only |

### Subjects
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/subjects` | A | active subjects (Muallim: `?include_inactive=true`) |
| POST | `/subjects` | M | |
| PATCH | `/subjects/{subject_id}` | M | rename, reorder, deactivate |

### Reference data
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/quran/surahs` | A | 114 surahs: `id`, `name_en`, `name_ar`, `ayah_count` (cacheable; used by portion pickers) |

### Learning progress (lessons)
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/progress` | S | `?from=&to=&subject_id=&lesson_type=&limit=&offset=`, newest first; Muallim may add `include_voided=true` (ignored for others). Parents and students never get `recorded_by`, void fields or voided entries |
| GET | `/students/{student_id}/progress/summary` | S | MU-053: per subject with entries, `{subject, latest, entries_last_30_days, average_rating_last_30_days}` in teaching order |
| POST | `/students/{student_id}/progress` | M | create entry (MU-053); the parent/student notification comes with MU-039. 422 details name each failing portion field |
| GET | `/students/{student_id}/progress/{entry_id}` | S | looked up by entry **and** student (PC3); voided → 404 for parents and students |
| PATCH | `/students/{student_id}/progress/{entry_id}` | M | audited (before/after of changed fields); the portion is re-checked as a whole; voided entries cannot be edited (422) |
| POST | `/students/{student_id}/progress/{entry_id}/void` | M | `{reason}` (1–300); voiding twice → 409 |
| POST | `/progress/bulk` | M | Today screen (MU-054): `{entries:[{student_id, …lesson}]}` (1–100) in one transaction, same rules as a single entry; one bad row saves nothing and every problem is named `entries.<n>.<field>`. A row may carry its own `id` (UUID, made on the phone, MU-064): an id already saved for the same student returns that lesson instead of recording it again, and an id used for another student or twice in one request is refused (`entries.<n>.id`) |

### Homework
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/homework` | S | `?status=` (repeatable)`&limit=&offset=`, latest due date first; Muallim may add `include_voided=true`. Parents and students never get `recorded_by`, void fields or voided items (MU-055) |
| POST | `/students/{student_id}/homework` | M | `{title, instructions?, subject_id?, assigned_on? (default today), due_on}`; due ≥ assigned, assigned not in the future, active subject, student not archived |
| GET | `/students/{student_id}/homework/{homework_id}` | S | by homework **and** student (PC3); voided → 404 for parents and students |
| PATCH | `/students/{student_id}/homework/{homework_id}` | M | edit and/or review (`status`, `reviewed_on` (default today), `quality_rating`, `review_remarks`); audited. Reviewed → `assigned` is 409; review fields without a review status, a rating on excused homework, or a review date before assigned or in the future are 422 |
| POST | `/students/{student_id}/homework/{homework_id}/void` | M | `{reason}`; voiding twice → 409; voided homework cannot be changed |
| GET | `/homework/due` | M | across students: `?on=YYYY-MM-DD` (default today)`&overdue=true`; unreviewed, not voided, students who have not left; oldest due first, with `student_name` |
| POST | `/homework` | M | MU-055: the same homework for several students `{…homework, student_ids: [1–200]}`; one problem assigns nothing, students named `student_ids.<n>` |

### Mistakes & corrections
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/mistakes` | S | `?status=` (repeatable)`&category=&severity=&limit=&offset=`, most recently noticed first; Muallim may add `include_voided=true`. Parents and students never get `recorded_by`, `progress_entry_id`, void fields or voided mistakes (MU-056) |
| POST | `/students/{student_id}/mistakes` | M | `{category, severity, description, noticed_on? (default today), subject_id?, progress_entry_id?, …location}`; the location uses the lesson portion rules but is optional; a linked lesson must be this student's and not voided |
| GET | `/students/{student_id}/mistakes/{mistake_id}` | S | includes `corrections[]`, newest first; by mistake **and** student (PC3) |
| PATCH | `/students/{student_id}/mistakes/{mistake_id}` | M | category, severity, description, noticed date (not after the first check), subject, lesson link and location; never the status (it is not an accepted field); audited |
| POST | `/students/{student_id}/mistakes/{mistake_id}/void` | M | `{reason}`; voiding twice → 409; voided mistakes take no edits or checks |
| POST | `/students/{student_id}/mistakes/{mistake_id}/corrections` | M | `{checked_on? (default today), result, remarks}`, append-only; returns the mistake. Its status follows the **latest check by date** (same day: the later entry), in the same transaction (V8); a check can't be before the noticed date or in the future |

### Revision schedule
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/revisions` | S | `?from=&to=&status=` (repeatable)`&newest_first=&limit=&offset=`; earliest first unless `newest_first`. Each item carries `rescheduled_from` / `rescheduled_to` (`{id, scheduled_for}`); parents and students don't get `recorded_by` (MU-057) |
| POST | `/students/{student_id}/revisions` | M | `{items: [{scheduled_for, subject_id?, …portion}]}`, 1–31 items, all-or-nothing; problems named `items.<n>.<field>`. The portion is required (lesson rules); at most a year ahead; not for archived students. Returns `{items}` |
| GET | `/students/{student_id}/revisions/{revision_id}` | S | by revision **and** student (PC3) |
| PATCH | `/students/{student_id}/revisions/{revision_id}` | M | Result: `status` done (`completed_on` default today, not future; optional `quality_rating`), missed (only once its day has come) or cancelled; `remarks`. A result never goes back to pending (409) and a rescheduled item keeps its result (409). While pending, `scheduled_for`, subject and portion can change. Audited |
| POST | `/students/{student_id}/revisions/{revision_id}/reschedule` | M | `{scheduled_for, mark_as?: missed\|cancelled, remarks?}` → 201 with the new pending item (same subject and portion, `rescheduled_from`). A pending original becomes missed (its day has come) or cancelled. New day after the original's and not in the past; done or already-rescheduled items → 409 |
| GET | `/revisions/due` | M | `?on=` (default today)`&overdue=`: pending revision scheduled up to that day, across students who have not left, oldest first, with `student_name` |

### Attendance
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/attendance` | S | `?from=&to=` (default: the current month, at most a year) → `{days, summary:{present, absent, late, excused, marked, rate}}`; `rate` = present + late as % of marked days (MU-054) |
| GET | `/attendance?date=YYYY-MM-DD` | M | whole class for a day: active students plus anyone already marked that day, `status` null when unmarked (MU-054) |
| PUT | `/attendance?date=YYYY-MM-DD` | M | bulk upsert `{records:[{student_id, status, remarks}]}` (1–200), one session per day; idempotent (unchanged rows are not audited); one bad row (unknown or archived student, repeated student, future day) saves nothing, details name `records.<n>.student_id` (V9). Absence notifications come with MU-039 |

### Reports
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/report` | S | `?from=&to=` (inclusive; default this month; at most a year, else 422) — lessons (total, average rating, outcomes, by type and by subject), homework due in the period (completion % = completed ÷ completed + incomplete), mistakes (noticed, major, corrected in the period, still open), attendance (% = present + late ÷ marked), revision scheduled in the period (completion % = done ÷ done + missed; rescheduled items counted as `moved`). Percentages are `null` when nothing counts. Voided records left out. Parent/student get the same figures for their own scope; anyone else 404 (MU-060). |
| GET | `/reports/class` | M | `?from=&to=` as above. One row per active or paused student, by name: lessons, average rating, homework %, mistakes still open, attendance %, revision %, with the counts behind each % (MU-060). |

### Books (MU-070)
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/books` | A | by title; `?subject_id=`; `?include_archived=true` (Muallim only, ignored for others) |
| POST | `/books/upload` | M | multipart: `title`, `file` (PDF, ≤ 30 MB else 413), optional `subject_id` → `201`. Not a PDF, damaged, password protected, empty or over 2000 pages → 422 on `file`. Audited |
| POST | `/books/link` | M | `{title, subject_id?, url}`: the server downloads the PDF once (https only, public addresses only, ≤ 3 redirects, ≤ 30 MB); a refused or failed download → 422 on `url`. Audited |
| GET | `/books/{book_id}` | A | the book with `page_sizes` (`[[width, height], …]` in points), `page_token`, `page_token_expires_at` (six hours). Archived books still open |
| PATCH | `/books/{book_id}` | M | `{title?, subject_id?, archived?}`. Audited |
| GET | `/books/{book_id}/pages/{page}` | page token | `?t=<page_token>&w=<pixels>` → `image/jpeg` at the nearest of 480/720/1080/1440 px wide, `Cache-Control: private, max-age=604800, immutable`. No or bad token → 401 (checked first); unknown page → 404 |

Lessons (`POST/PATCH /students/{id}/progress`, `POST /progress/bulk`) take an optional `book_id`: pages are then 1 to the book's page count, otherwise 1–604. A new lesson needs a book that is not archived; a lesson keeps its book even after it is archived. Lessons return `book: {id, title}` or `null`.

### Online classes (MU-069)
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/students/{student_id}/meeting-room` | M | the student's link `{provider, join_url, updated_at}`, or `null` |
| PUT | `/students/{student_id}/meeting-room` | M | `{provider: zoom\|google_meet, join_url}`. Zoom: `https://…zoom.us/j/<9–11 digits>` or `/my/<name>` (passcode kept); Meet: `https://meet.google.com/abc-defg-hij` (stored plain). A meeting already used by another student is 422 and names nobody; archived students are 422. Audited with the provider and meeting key, never the link |
| DELETE | `/students/{student_id}/meeting-room` | M | `204`; an open invitation ends with it; no link → 404 |
| POST | `/students/{student_id}/meeting-invitations` | M | `{minutes: 15–180 (default 60)}` → `201`; needs a link and a current student (422). Replaces an open invitation. Notifies the student and linked parents |
| GET | `/students/{student_id}/meeting-invitations/open` | S | the open invitation with its link, or `null` (ended or expired → `null`). The Muallim's view adds `ended_at`, `joined_by_name` |
| POST | `/students/{student_id}/meeting-invitations/{invitation_id}/end` | M | ended or expired → 409 |
| POST | `/students/{student_id}/meeting-invitations/{invitation_id}/joined` | Student, linked parent | records the first join; the Muallim is refused (403); ended or expired → 409 |
| GET | `/meeting-invitations/open` | A | open invitations for the students you can see (yourself, your children; the Muallim: everyone), newest first; archived students left out |

### Notifications
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/notifications` | A | own only, newest first; `?unread=true&limit=&offset=` (MU-058) |
| GET | `/notifications/unread-count` | A | `{count}` |
| POST | `/notifications/{notification_id}/read` | A | 404 if not own (S4); reading again keeps the first `read_at`. Self-service: allowed for parents and students |
| POST | `/notifications/read-all` | A | `{updated}`; only your own |

### Audit
| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/audit-logs` | M | `?entity_type=&entity_id=&limit=` newest first, with `actor_name` (MU-053) |

## 3. Example: create progress entry

```http
POST /api/v1/students/2b0c…/progress
Authorization: Bearer eyJ…
Content-Type: application/json

{
  "subject_id": "a91e…",
  "entry_date": "2026-12-09",
  "lesson_type": "sabaq",
  "surah_from": 78, "ayah_from": 1, "surah_to": 78, "ayah_to": 16,
  "quality_rating": 4,
  "outcome": "completed",
  "remarks": "Good fluency; watch madd lengths."
}
```
`201 Created` → the entry (Muallim schema). Errors: `404` student not found, `422` ayah 16 > ayah_count, `403` caller not Muallim.

## 4. Notifications produced (same transaction as the write)

| Event | Recipients |
|---|---|
| Progress entry created (single or Today bulk) | linked parents + student login |
| Homework assigned (one or several students) / first review | linked parents + student |
| Mistake recorded (major only) / a check moves it to corrected | linked parents + student |
| Attendance newly marked absent | linked parents |
| Revision items scheduled (one per batch) | student |
| Online class invitation (MU-069); withdrawn when it ends or is replaced. Never contains the link | linked parents + student |

Recipients are **active** accounts only; archived students generate none. Text names the child and the record, never private notes. Voiding a lesson, homework or mistake deletes its notifications (MU-058).

In-app only in v1. Expo push (via a `push_tokens` table and the Expo push API, sent after commit) is a later phase.

## 5. Performance notes

Expected data volume is small (≈ 50 students × 1–3 entries/day). Indexes in DATABASE-DESIGN.md cover all list filters. Dashboard/report queries are plain SQL aggregates; no caching layer.
