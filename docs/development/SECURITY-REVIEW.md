# Security review (MU-061)

Pre-launch review for MU-049, run on 2026-12-10 against `develop` after the v0.5.0 release. It covers the backend API and the mobile app. The server set-up (firewall, TLS, Caddy) is reviewed with deployment in MU-046.

## 1. Dependency audit

| Tool | Scope | Result |
|---|---|---|
| `pip-audit` 2.10 (`.venv/bin/pip-audit --local`) | backend, runtime and dev packages | No known vulnerabilities |
| `npm audit` | mobile, all packages | 22 moderate, 0 high, 0 critical |

**npm findings, accepted.** All 22 are moderate advisories in `glob` (GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g) and `minimatch` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). They arrive through `expo` (its build fingerprinting) and `jest` / `jest-expo`.
- They run on the developer's machine and the build server, matching our own source files.
- They are not in the app bundle and never see user input.
- `npm audit fix --force` would install an incompatible Expo version.
- Revisit when Expo or Jest update these dependencies. Re-run `npm audit` before each release.

**How to re-run:**
- Backend: `cd backend && .venv/bin/pip-audit --local`, with `pip-audit` in the dev extras.
- Mobile: `cd mobile && npm audit`.

## 2. Review

| Area | Checked | Result |
|---|---|---|
| Sign-in | bcrypt cost 12; one hash check on every path (no user enumeration by timing); identical errors; lockout after 5 wrong passwords for 15 minutes | OK |
| Tokens | HS256 only, required claims; secret of at least 32 bytes in staging and production (startup fails otherwise); refresh tokens stored hashed, rotated, reuse detected; every request re-checks `is_active` and `token_version`, so deactivation and sign-out-everywhere apply at once | OK |
| Write permissions | Every write route is discovered and refused to parents and students (`test_permission_matrix.py`) | OK |
| Read permissions | No route-wide test before this review | **Fixed:** `test_read_scope.py` discovers every GET route and fails on an unclassified one. Muallim-only reads refuse families (403); every student-scoped read is allowed for the linked parent and the student, and is 404 for an unlinked parent and for another child (PC2/S2); every route but `/health` needs sign-in |
| Private fields | Muallim notes, void details and `recorded_by` are only in Muallim schemas; reports and dashboards return figures and public schemas only | OK |
| Logging | The app logs no bodies, tokens or passwords. Unhandled errors log method, path and request ID, without the query | **Fixed:** uvicorn's access log printed full URLs, so a student's name typed into search reached the log. A filter now drops the query string (path kept) |
| Response headers | None were set | **Fixed:** every response has `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, plus HSTS when deployed. Unhandled 500 errors, answered outside the middleware, get the same headers. The server header (`uvicorn`) is no longer sent |
| API docs | Swagger and OpenAPI are off in staging and production by default (`ENABLE_DOCS` overrides) | OK |
| CORS | Off unless `CORS_ORIGINS` is set; `*` refused when deployed; no credentials. The mobile app does not need CORS | OK |
| Input | `extra="forbid"`, lengths and enums on every body; SQL only through SQLAlchemy; date ranges capped at a year | OK |
| Errors | One envelope; no stack traces, SQL or other students' IDs | OK |
| Mobile | Tokens only in SecureStore (no AsyncStorage fallback); no `console` logging in `src`; only `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_ENV` in the bundle; HTTPS required outside development | OK |
| Privacy requests | Not possible before this review | **Added:** `export-student` and `delete-student` CLI commands (MU-050); there is no HTTP route |

## 3. Accepted risks and follow-ups

| # | Risk | Decision |
|---|---|---|
| R1 | No per-IP rate limit on sign-in (lockout is per account) | **Resolved in MU-062:** 20 attempts per address per 15 minutes in the API (Caddy's standard build has no rate limiter); the address comes from Caddy's `X-Forwarded-For` |
| R2 | No request-size limit in the app | **Resolved in MU-062:** Caddy refuses bodies over 1 MB (413) |
| R3 | Moderate npm advisories in build and test tooling | Accepted (§1); re-check before each release |
| R4 | One JWT secret; changing it signs everyone out | Accepted; documented in `DEPLOYMENT.md` §4 |
| R5 | A deleted student's data stays in backups until they expire | Accepted; the delete command says so, and backups are kept 30 days (MU-047) |
| R6 | The Phase 5 screens have not had a manual check on a phone | Before launch, with the EAS preview build: the checklist is in `MOBILE-BUILDS.md` §5 |
| R7 | Offline mode (MU-064) keeps the class list (student names), subjects and unsent Today saves in AsyncStorage, which isn't encrypted by the app | Accepted: the data stays in the app's private storage (iOS also protects files until first unlock). Only the Muallim's own class is kept, never tokens. It is per account and removed on sign-out, at the end of a session, and when another account signs in |
| R8 | Push notifications (MU-065) pass a short title (a child's name and what happened) through Expo and Apple or Google | Accepted: off unless the server sets `PUSH_ENABLED` and the person turns them on. Only the title and ids are sent, never details, remarks or notes; it is declared in the privacy policy and store answers. Tokens are per person, removed on sign-out and when all sessions end, and a token can only be removed by its owner |
