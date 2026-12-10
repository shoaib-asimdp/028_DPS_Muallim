# Release Plan

Each phase is a release increment. A phase ends with a regression run, migration verification, a `develop` → `main` release PR, and **owner approval before the next phase starts** ([workflow §10](../development/DEVELOPMENT-WORKFLOW.md#10-phase-completion)). Technical detail per phase: [../IMPLEMENTATION-ROADMAP.md](../IMPLEMENTATION-ROADMAP.md).

| Phase | Release | Goal | Stories | Tag on `main` | Status |
|---|---|---|---|---|---|
| 0 | Planning | Architecture, data model, API, permissions, process | MU-001 | `v0.0.0-plan` | Done |
| 1 | Foundations | Backend + mobile skeleton, login for all roles, role-based navigation | MU-002 – MU-009 | — (in `v0.5.0`) | Released in `v0.5.0` |
| 2 | People | Students, parents, links, student logins, subjects | MU-010 – MU-019 | — (in `v0.5.0`) | Released in `v0.5.0` |
| 3 | Daily record | Lesson progress, Today screen, attendance, parent/student views | MU-020 – MU-027 | — (in `v0.5.0`) | Released in `v0.5.0` |
| 4 | Practice | Homework, mistakes + correction history, revision | MU-028 – MU-038 | — (in `v0.5.0`) | Released in `v0.5.0` |
| 5 | Insight | Notifications, three dashboards, reports | MU-039 – MU-045 | `v0.5.0` | Released (2026-12-10) |
| 6 | Launch | Deployment, backups, EAS builds, security review, data requests | MU-046 – MU-050 | `v1.0.0` | In Progress |

## Suggested order within Phase 1

1. MU-002 Backend foundation
2. MU-003 Mobile foundation (can run in parallel with MU-002)
3. MU-004 Muallim bootstrap
4. MU-005 Login
5. MU-006 Refresh and logout
6. MU-007 Password change
7. MU-008 Lockout
8. MU-009 Role-based navigation

## Minimum usable release

Phases 1–3 together give a usable pilot: the Muallim records daily lessons and attendance, and parents/students can view them. A pilot with a few families can start after Phase 3 on a staging server (subject to MU-046 basics), with the rest following.

## Release checklist (each phase)

- [ ] All phase stories `Done` or reported as incomplete with reasons
- [ ] Full regression suite executed on `develop`; results recorded
- [ ] Migrations verified up/down/up on an empty database
- [ ] Docs updated (backlog statuses, API/DB docs)
- [ ] Release PR `develop` → `main` opened and approved by the owner
- [ ] Tag created after merge

## Release record

### `develop` → `main` after Phase 5 (2026-12-10)

Phases 1–4 were finished on `develop` without a release to `main`, so this first release brings Phases 1–5 to `main` together.

- **Stories:**
  - All MU-002 – MU-045 are Done, through the combined stories MU-051 – MU-060.
  - Phase 6 (MU-046 – MU-050) is not started.
- **Regression on `develop` (2026-12-10):**
  - Backend: ruff, format and mypy clean; `pytest -W error`: 555 passed.
  - Mobile: `tsc`, eslint `--max-warnings=0`; jest: 294 passed with no console warnings.
- **Migrations:** on a new empty database, `upgrade head`, `downgrade base`, then `upgrade head` again: 11 steps each way, ending at `0011 (head)`.
- **Not done:** a recorded manual device pass. The Phase 5 screens (alerts, dashboards, reports) have not been tried by hand on a phone.
- **Merged:** #38 on 2026-12-10. **Tags:** `v0.5.0` on the release merge commit; `v0.0.0-plan` on the Phase 0 commit. The phase tags `v0.1.0` – `v0.4.0` were not created, because those phases were released together in `v0.5.0`.
