# Product Backlog

Single source of truth for story **status**. Story details: [USER-STORIES.md](USER-STORIES.md). Statuses: `Backlog` → `Ready` → `In Progress` → `In Review` → `Done` (also `Blocked`, `Cancelled`).

Priority uses MoSCoW: **Must**, **Should**, **Could**.

Issues are created on GitHub when a phase is approved to start ([workflow §7](../development/DEVELOPMENT-WORKFLOW.md#7-github-issues)).

| ID | Title | Epic | Phase | Role | Priority | Status | Issue | PR |
|---|---|---|---|---|---|---|---|---|
| MU-001 | Development process and user story documentation | E0 | 0 | Muallim (project owner) | Must | Done | [#1](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/1) | [#10](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/10) |
| MU-002 | Backend project foundation | E1 | 1 | Muallim (enabler) | Must | Done | [#2](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/2) | [#11](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/11) |
| MU-003 | Mobile app foundation and design system | E1 | 1 | Muallim, Parent, Student (enabler) | Must | Done | [#3](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/3) | [#12](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/12) |
| MU-004 | Muallim account bootstrap | E2 | 1 | Muallim | Must | Done | [#4](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/4) | [#13](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/13) |
| MU-005 | User login | E2 | 1 | Muallim, Parent, Student | Must | Done | [#5](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/5) | [#14](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/14) |
| MU-006 | Session refresh and logout | E2 | 1 | Muallim, Parent, Student | Must | Done | [#6](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/6) | [#15](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/15) |
| MU-007 | Change password and forced first-login change | E2 | 1 | Muallim, Parent, Student | Must | Done | [#7](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/7) | [#16](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/16) |
| MU-008 | Account lockout after failed logins | E2 | 1 | Muallim, Parent, Student | Must | Done (MU-051) | [#8](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/8) | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-009 | Role-based navigation | E2 | 1 | Muallim, Parent, Student | Must | Done (MU-051) | [#9](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/9) | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-010 | Create a student record | E3 | 2 | Muallim | Must | Done (MU-051) | — | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-011 | View and search students (scoped list) | E3 | 2 | Muallim, Parent, Student | Must | Done (MU-051) | — | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-012 | Edit and archive a student | E3 | 2 | Muallim | Must | Done (MU-051) | — | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-013 | Create and manage parent accounts | E3 | 2 | Muallim | Must | Done (MU-052) | — | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-014 | Link parents to students | E3 | 2 | Muallim | Must | Done (MU-052) | — | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-015 | Create a student login | E3 | 2 | Muallim | Should | Done (MU-052) | — | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-016 | Reset password and deactivate accounts | E3 | 2 | Muallim | Must | Done (MU-052) | — | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-017 | Manage subjects | E3 | 2 | Muallim | Must | Done (MU-051) | — | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-018 | Parent sees linked children and switches child | E3 | 2 | Parent | Must | Done (MU-052) | — | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-019 | Student sees own profile | E3 | 2 | Student | Should | Done (MU-052) | — | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-020 | Record lesson progress | E4 | 3 | Muallim | Must | Done (MU-053) | — | [#22](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/22) |
| MU-021 | Today quick entry | E4 | 3 | Muallim | Should | Done (MU-054) | — | [#24](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/24) |
| MU-022 | Edit or void a progress entry with history | E4 | 3 | Muallim | Must | Done (MU-053) | — | [#22](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/22) |
| MU-023 | Mark daily attendance | E5 | 3 | Muallim | Must | Done (MU-054) | — | [#24](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/24) |
| MU-024 | Parent views child's learning progress | E4 | 3 | Parent | Must | Done (MU-053) | — | [#22](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/22) |
| MU-025 | Parent views child's attendance | E5 | 3 | Parent | Must | Done (MU-054) | — | [#24](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/24) |
| MU-026 | Student views my lessons and progress | E4 | 3 | Student | Must | Done (MU-053) | — | [#22](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/22) |
| MU-027 | Student learning history | E4 | 3 | Student | Should | Done (MU-053) | — | [#22](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/22) |
| MU-028 | Assign homework | E6 | 4 | Muallim | Must | Done (MU-055) | — | [#26](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/26) |
| MU-029 | Review homework | E6 | 4 | Muallim | Must | Done (MU-055) | — | [#26](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/26) |
| MU-030 | Record a mistake | E7 | 4 | Muallim | Must | Done (MU-056) | — | [#28](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/28) |
| MU-031 | Record correction checks (correction history) | E7 | 4 | Muallim | Must | Done (MU-056) | — | [#28](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/28) |
| MU-032 | Schedule revision | E8 | 4 | Muallim | Must | Done (MU-057) | — | [#30](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/30) |
| MU-033 | Record revision result | E8 | 4 | Muallim | Must | Done (MU-057) | — | [#30](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/30) |
| MU-034 | Parent views homework | E6 | 4 | Parent | Must | Done (MU-055) | — | [#26](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/26) |
| MU-035 | Parent views mistakes and correction status | E7 | 4 | Parent | Must | Done (MU-056) | — | [#28](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/28) |
| MU-036 | Student views my homework | E6 | 4 | Student | Must | Done (MU-055) | — | [#26](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/26) |
| MU-037 | Student views my mistakes | E7 | 4 | Student | Must | Done (MU-056) | — | [#28](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/28) |
| MU-038 | Student views revision schedule | E8 | 4 | Student | Must | Done (MU-057) | — | [#30](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/30) |
| MU-039 | Generate in-app notifications | E9 | 5 | Parent, Student | Must | Done (MU-058) | — | [#32](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/32) |
| MU-040 | View notifications | E9 | 5 | Muallim, Parent, Student | Must | Done (MU-058) | — | [#32](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/32) |
| MU-041 | Muallim dashboard | E10 | 5 | Muallim | Must | Done (MU-059) | — | [#34](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/34) |
| MU-042 | Parent dashboard | E10 | 5 | Parent | Must | Done (MU-059) | — | [#34](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/34) |
| MU-043 | Student dashboard | E10 | 5 | Student | Must | Done (MU-059) | — | [#34](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/34) |
| MU-044 | Student progress report | E10 | 5 | Muallim, Parent, Student | Should | Done (MU-060) | — | [#36](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/36) |
| MU-045 | Class report | E10 | 5 | Muallim | Could | Done (MU-060) | — | [#36](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/36) |
| MU-046 | Production deployment on a VPS | E11 | 6 | Muallim | Must | Done (MU-062) | — | [#42](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/42) |
| MU-047 | Automated backups and restore | E11 | 6 | Muallim | Must | Done (MU-062) | — | [#42](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/42) |
| MU-048 | Android and iOS builds with EAS | E11 | 6 | Muallim, Parent, Student | Must | Done | [#43](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/43) | [#44](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/44) |
| MU-049 | Security review and dependency audit | E11 | 6 | Muallim | Must | Done (MU-061) | — | [#40](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/40) |
| MU-050 | Student data export and deletion on request | E11 | 6 | Muallim, Parent | Should | Done (MU-061) | — | [#40](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/40) |
| MU-051 | Muallim manages students (combines MU-008, MU-009, MU-010, MU-011, MU-012, MU-017) | E2+E3 | 1–2 | Muallim, Parent, Student | Must | Done | [#17](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/17) | [#18](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/18) |
| MU-052 | Muallim manages family accounts (combines MU-013, MU-014, MU-015, MU-016, MU-018, MU-019) | E3 | 2 | Muallim, Parent, Student | Must | Done | [#19](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/19) | [#20](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/20) |
| MU-053 | Lesson progress (combines MU-020, MU-022, MU-024, MU-026, MU-027) | E4 | 3 | Muallim, Parent, Student | Must | Done | [#21](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/21) | [#22](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/22) |
| MU-054 | Attendance and Today (combines MU-021, MU-023, MU-025) | E4+E5 | 3 | Muallim, Parent | Must | Done | [#23](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/23) | [#24](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/24) |
| MU-055 | Homework (combines MU-028, MU-029, MU-034, MU-036) | E6 | 4 | Muallim, Parent, Student | Must | Done | [#25](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/25) | [#26](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/26) |
| MU-056 | Mistakes and corrections (combines MU-030, MU-031, MU-035, MU-037) | E7 | 4 | Muallim, Parent, Student | Must | Done | [#27](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/27) | [#28](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/28) |
| MU-057 | Revision (combines MU-032, MU-033, MU-038) | E8 | 4 | Muallim, Parent, Student | Must | Done | [#29](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/29) | [#30](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/30) |
| MU-058 | Notifications (combines MU-039, MU-040) | E9 | 5 | Muallim, Parent, Student | Must | Done | [#31](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/31) | [#32](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/32) |
| MU-059 | Dashboards (combines MU-041, MU-042, MU-043) | E10 | 5 | Muallim, Parent, Student | Must | Done | [#33](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/33) | [#34](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/34) |
| MU-060 | Reports (combines MU-044, MU-045) | E10 | 5 | Muallim, Parent, Student | Should | Done | [#35](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/35) | [#36](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/36) |
| MU-061 | Security review and privacy requests (combines MU-049, MU-050) | E11 | 6 | Muallim, Parent | Must | Done | [#39](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/39) | [#40](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/40) |
| MU-062 | Production server and backups (combines MU-046, MU-047) | E11 | 6 | Muallim | Must | Done | [#41](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/41) | [#42](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/42) |
| MU-063 | Privacy policy and store privacy details | E11 | 6 | Muallim, Parent, Student | Must | Done | [#45](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/45) | [#46](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/46) |
| MU-064 | Offline Today screen | E4 | Later | Muallim | Should | Done | [#47](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/47) | [#48](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/48) |
| MU-065 | Homework acknowledgement and push notifications | E9 | Later | Muallim, Parent, Student | Should | Done | [#49](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/49) | [#50](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/50) |
| MU-066 | Share reports as PDF | E10 | Later | Muallim, Parent, Student | Could | Done | [#51](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/51) | [#52](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/52) |
| MU-067 | Dark theme, Urdu and right-to-left layout | E1 | Later | Muallim, Parent, Student | Could | Done | [#53](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/53) | [#54](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/54) |
| MU-068 | Quran reader with tap-to-mark lessons | E4 | Later | Muallim, Parent, Student | Should | Done | [#55](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/55) | [#56](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/56) |
| MU-069 | Online classes with a private meeting link per student | E12 | Later | Muallim, Parent, Student | Should | Done | [#57](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/57) | [#58](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/58) |
| MU-070 | Books read in the app, with tap-to-mark pages | E4 | Later | Muallim, Parent, Student | Should | In Review | [#59](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/59) | [#60](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/60) |
| MU-071 | Professional icons and a more polished look | E1 | Later | Muallim, Parent, Student | Could | In Review | [#61](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/61) | [#62](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/62) |
| MU-072 | A calm, designed look | E1 | Later | Muallim, Parent, Student | Could | In Review | [#63](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/63) | [#64](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/64) |
| MU-073 | Real downloaded icons (Lucide) | E1 | Later | Muallim, Parent, Student | Could | In Review | [#65](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/65) | [#66](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/66) |
| MU-074 | Blue brand and a richer, designed layout | E1 | Later | Muallim, Parent, Student | Could | In Review | [#67](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/67) | [#68](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/68) |
| MU-075 | WhatsApp for families, and real Zoom, Google Meet and WhatsApp logos | E1 | Later | Muallim, Parent, Student | Could | In Review | [#69](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/69) | [#70](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/70) |
| MU-076 | Start class in one tap, in the student's own meeting | E1 | Later | Muallim | Should | In Review | [#71](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/71) | [#72](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/72) |
| MU-077 | Join the class inside the app | E1 | Later | Muallim, Parent, Student | Should | In Review | [#73](https://github.com/shoaib-asimdp/028_DPS_Muallim/issues/73) | [#74](https://github.com/shoaib-asimdp/028_DPS_Muallim/pull/74) |

## Blocked by open questions

Resolved: Qur'an and Arabic learning are in scope (2026-12-09). Resolved: login ID is one free-text field (letters, digits, `. _ + -`), so a phone number or a username both work (MU-052). Resolved: one attendance session per student per day (2026-12-09, MU-054). Remaining questions must be answered before the listed stories move to `Ready` (see [PROJECT-OVERVIEW §5](../PROJECT-OVERVIEW.md#5-domain-quran-and-arabic-learning)):

| Question | Affects |
|---|---|
| Push notifications at launch? | MU-039, MU-040 (scope) |
| Urdu / RTL needed? | MU-003 (i18n setup) |
