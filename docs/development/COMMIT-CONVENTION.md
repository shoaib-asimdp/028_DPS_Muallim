# Commit Convention

Muallim uses [Conventional Commits](https://www.conventionalcommits.org/) with the **story ID as the scope**.

```
<type>(MU-###): <imperative summary, lowercase, no trailing period, ≤ 72 chars>

<optional body: what and why, wrapped at 72 chars>

<optional footer: Refs #<issue>, BREAKING CHANGE: …, Co-Authored-By: …>
```

## Types

| Type | Use for |
|---|---|
| `feat` | New user-facing or API functionality |
| `fix` | Bug fix |
| `test` | Adding or correcting tests only |
| `docs` | Documentation only |
| `refactor` | Code change with no behaviour change |
| `chore` | Tooling, dependencies, configuration |
| `ci` | CI pipeline changes |
| `build` | Docker, EAS, packaging |
| `perf` | Performance improvement |

## Examples

```
feat(MU-005): implement login with access and refresh tokens
test(MU-005): add authentication integration tests
feat(MU-010): add student creation endpoint and screen
fix(MU-031): keep mistake status in sync with latest correction
docs(MU-001): document user stories and development workflow
chore(MU-002): add pytest, ruff and dockerised postgres
```

## Rules

- Every commit references exactly one story ID.
- One logically complete, tested change per commit. Don't mix stories.
- Don't create empty commits.
- Don't make one huge commit for a whole phase.
- Stage files explicitly by path. Never `git add .` / `git add -A`.
- Never commit `.env` files, secrets, real personal data or database dumps.
- Never amend or rebase commits that have been pushed.
- AI-assisted commits end with the `Co-Authored-By` trailer.

## Branch names

`feature/MU-###-short-description`, `bugfix/MU-###-short-description` (lowercase, hyphens).

## Pull request titles

`MU-###: <story title>`, e.g. `MU-005: User login`.
