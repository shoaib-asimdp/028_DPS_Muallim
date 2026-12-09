# Muallim – Student Learning and Progress Tracker

**Status:** Phase 0 (planning) — no application features implemented yet.
**Last updated:** 2026-12-09

## 1. Purpose

Muallim is a lightweight mobile application for **one teacher (the Muallim)** who teaches several students. The Muallim records each student's learning progress, homework, mistakes and corrections, revision and attendance. Parents and students sign in to *view* their own information.

It is deliberately **not** an academy ERP: one Muallim, no multi-tenancy, no billing, no media storage.

## 2. Users and roles

| Role | Count | Can do |
|---|---|---|
| **Muallim** | Exactly one per deployment | Everything: manage students and parent accounts, record and correct all official learning records, view reports |
| **Parent** | Many | View information about their **linked children only**; read notifications; change own password |
| **Student** | Many | View **their own** information only; read notifications; change own password |

Full rules: [ROLE-PERMISSIONS.md](ROLE-PERMISSIONS.md).

## 3. Functional scope

### Muallim
Dashboard · Student management · Learning progress tracking · Homework management · Mistake tracking · Correction history · Revision management · Attendance · Reports · Notifications

### Parent
Dashboard · Child's learning progress · Homework · Mistake & correction status · Attendance · Notifications

### Student
Dashboard · My lessons · My progress · My homework · My mistakes · Revision schedule · Learning history

## 4. Out of scope (hard restrictions)

- Multiple Muallim accounts or multiple academies
- Subscriptions, billing, payments
- Audio/video recording or storage (no file uploads at all in v1)
- AI features
- Microservices, Redis, Celery, message queues
- Self-registration (all accounts are created by the Muallim)

## 5. Domain: Qur'an and Arabic learning

**Confirmed by the product owner:** the app supports **Qur'an and Arabic learning progress**. Structured fields cover Qur'an ranges and textbook lessons; free text covers anything else.

| Term | Meaning in this app |
|---|---|
| **Subject** | A learning track. Seeded: Noorani Qaida, Nazra (reading), Hifz (memorisation), Tajweed, Duas, Arabic Language. The Muallim can add more. |
| **Sabaq** | New lesson for the day |
| **Sabqi** | Revision of recently learned lessons |
| **Manzil** | Revision of older memorised portions |
| **Portion** | What was covered: Qur'an range (surah:ayah → surah:ayah), mushaf page range, textbook lesson number (Qaida or Arabic book), and/or free text |
| **Arabic learning** | Recorded as a subject of kind `arabic` (reading, vocabulary, grammar, writing) using lesson numbers and free text; mistakes have Arabic-specific categories (grammar, vocabulary, writing) |

Arabic text (surah names, remarks the Muallim types in Arabic) is displayed right-to-left inside an otherwise English, left-to-right UI.

Open questions for the product owner (defaults in brackets are used if not answered):

1. ~~Is the teaching Qur'an-focused?~~ **Resolved:** Qur'an and Arabic learning.
2. One class session per student per day, or several? (Attendance currently assumes **one record per student per day**.) **Resolved (2026-12-09):** one session per student per day.
3. Should young students without a phone have a login? (Model supports students **with or without** login.)
4. How do parents/students sign in — phone number or username? (Design uses a unique **login ID**, which can be a phone number.) **Resolved (MU-052):** one free-text login ID; a phone number or a username both work.
5. Push notifications needed at launch, or are in-app notifications enough for v1? (Plan: in-app in v1, Expo push in a later phase.)
6. Languages: English only, or Urdu/Arabic UI (RTL) needed? (Plan: English v1, i18n-ready strings.)

## 6. Business rules

| # | Rule | Enforced by |
|---|---|---|
| BR1 | Only one Muallim account manages the application | DB partial unique index + CLI-only creation |
| BR2 | A parent can have one or more linked children (and a child several parents) | `parent_student_links` many-to-many |
| BR3 | A student login belongs to exactly one student profile | `students.user_id` UNIQUE |
| BR4 | Parents can only view their linked children | `get_accessible_student` (404 otherwise) |
| BR5 | Students can only view their own information | `get_accessible_student` (404 otherwise) |
| BR6 | Only the Muallim modifies official progress, homework evaluations and mistake evaluations | `require_muallim` on every write route |
| BR7 | Historical learning records are preserved | No delete endpoints, void with reason, audit log, FK `RESTRICT` |
| BR8 | No unnecessary personal information | Minimal schema; `extra="forbid"` rejects extra fields |

All rules are enforced on the **backend**; the mobile app only mirrors them for usability. Mapping to tests: [ROLE-PERMISSIONS.md §7](ROLE-PERMISSIONS.md#7-business-rules-enforcement-and-tests).

## 7. Non-functional goals

- **Privacy:** student data visible only to the Muallim, the student, and linked parents. Muallim's private notes are never shown to parents/students.
- **Data minimisation:** only data needed to teach and to sign in is collected (see [DATABASE-DESIGN.md §6](DATABASE-DESIGN.md#6-data-privacy-and-minimisation)). No date of birth, no email, no address, no photos.
- **History preserved:** official learning records are never hard-deleted; edits are audited.
- **Simple ops:** one FastAPI container + one PostgreSQL container on a small VPS, behind a TLS reverse proxy.
- **Low cost:** expected size is tens of students, so the design favours simplicity over scale.

## 8. Documentation index

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack, folder structure, backend layering, mobile navigation, design system, validation & error handling, deployment |
| [DATABASE-DESIGN.md](DATABASE-DESIGN.md) | Entities, relationships, constraints, indexes, history/audit |
| [API-DESIGN.md](API-DESIGN.md) | Endpoints, conventions, auth flow, error format |
| [ROLE-PERMISSIONS.md](ROLE-PERMISSIONS.md) | Authentication & authorization rules, permission matrix |
| [IMPLEMENTATION-ROADMAP.md](IMPLEMENTATION-ROADMAP.md) | Phase-wise plan with exit criteria |
| [development/TESTING-STRATEGY.md](development/TESTING-STRATEGY.md) | Test layers, required test cases, tooling |
| [development/DEVELOPMENT-WORKFLOW.md](development/DEVELOPMENT-WORKFLOW.md) | Story-based workflow, branching, PRs, Definition of Done |
| [development/COMMIT-CONVENTION.md](development/COMMIT-CONVENTION.md) | Conventional Commits with story IDs |
| [product/USER-STORIES.md](product/USER-STORIES.md) | All user stories MU-001 – MU-050 |
| [product/PRODUCT-BACKLOG.md](product/PRODUCT-BACKLOG.md) | Story status, priority, issue and PR links |
| [product/RELEASE-PLAN.md](product/RELEASE-PLAN.md) | Phases as releases, story allocation |
