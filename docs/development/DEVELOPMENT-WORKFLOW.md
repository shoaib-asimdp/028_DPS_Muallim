# Development Workflow

All work on Muallim follows **user-story-based development**:

```
Project → Phase → Epic → User Story → Tasks → Tests → Commit
```

Every functional change belongs to exactly one user story (`MU-###`) in [../product/USER-STORIES.md](../product/USER-STORIES.md). Story IDs are never reused, even if a story is dropped (mark it `Cancelled` instead).

## 1. Branching

| Branch | Purpose | Rules |
|---|---|---|
| `main` | Stable, tested releases | No direct development. Updated only by merging `develop` at phase completion via PR. |
| `develop` | Integrated development | Receives story branches through pull requests only. |
| `feature/MU-###-short-description` | One user story | Branched from `develop`; one story per branch. |
| `bugfix/MU-###-short-description` | Fix belonging to a story | Branched from `develop`; references the story the bug belongs to. |

- Short description: lowercase, hyphenated, ≤ 5 words (e.g. `feature/MU-005-user-login`).
- Never rewrite shared history: no force push, no rebase of pushed branches, no `git reset --hard`, no `git clean -fd`.
- Never delete a branch with unmerged work.
- Merged feature branches may be deleted after the PR is merged.

## 2. Story statuses

`Backlog` → `Ready` → `In Progress` → `In Review` (PR open) → `Done` (PR merged, DoD met). Also `Blocked` and `Cancelled`.
Status is kept in [../product/PRODUCT-BACKLOG.md](../product/PRODUCT-BACKLOG.md) and mirrored by the GitHub issue (open / closed via PR `Closes #N`).

## 3. Mandatory steps for every story

1. Read the story in `USER-STORIES.md`.
2. Verify the acceptance criteria are clear and testable; ask before starting if not.
3. Inspect relevant existing code.
4. Check `git status` and the current branch; keep any unrelated uncommitted work untouched.
5. Create or switch to `feature/MU-###-…` from an up-to-date `develop`.
6. Implement the smallest complete functionality that meets the acceptance criteria.
7. Write unit tests.
8. Write integration tests where applicable (API + DB, screen + navigation).
9. Run the relevant tests.
10. Run linting and type checking (`ruff`, `mypy` / `tsc --noEmit`, `expo lint`).
11. Review the diff (`git diff`, `git diff --staged`).
12. Remove debug code, stray logs and unintended files.
13. Check for secrets and personal data (see §6).
14. Stage only the story's files, by explicit path. Never `git add .` or `git add -A`.
15. Commit following [COMMIT-CONVENTION.md](COMMIT-CONVENTION.md).
16. Push the branch and open a PR into `develop` that references the story and its issue.
17. Update the story status in `PRODUCT-BACKLOG.md`.
18. Report using the format in §8.

A story may have several commits (e.g. `feat` + `test` + `docs`), but each commit must be a logically complete, tested change. No empty commits, and no single commit for a whole phase.

## 4. Testing gate

- Never commit a story with failing required tests.
- Never report tests as passing without running them; report the command and the actual result.
- When tests fail: investigate, fix, rerun. Report any unresolved failure honestly and leave the story `In Progress` or `Blocked`.
- Never skip, delete or weaken tests just to get a commit in.

Details: [TESTING-STRATEGY.md](TESTING-STRATEGY.md).

## 5. Pull requests

- Title: `MU-###: <story title>`.
- Body: summary, `Closes #<issue>`, acceptance-criteria checklist, tests run with results, security notes, screenshots for UI changes.
- Base branch: `develop`. Phase release PR: `develop` → `main`.
- Code review: the author self-reviews the diff before opening the PR; the project owner reviews and approves. Claude does **not** merge PRs unless the owner explicitly asks for it.

## 6. Secrets and personal data checklist (before every commit)

- [ ] No `.env` files, keys, tokens or passwords (only `.env.example` with placeholder values).
- [ ] No real student, parent or contact data in fixtures, seeds, screenshots or logs. Tests use fake names.
- [ ] No database dumps.
- [ ] `git diff --staged` reviewed line by line.
- The repository is **public**. Treat every commit as published.

## 7. GitHub issues

- Each story gets an issue titled `MU-###: <title>`, with the story statement and acceptance criteria in the body, plus labels `story`, `phase-N` and the epic label.
- Issues are created for a phase's stories when that phase is approved to start. Later phases stay documented only in `USER-STORIES.md` until then, so their issues don't drift while requirements may still change.
- If `gh` is not available or not authenticated, the exact commands are given to the owner instead. Nothing is reported as created unless the command succeeded.

## 8. Story completion report

```
Story ID:
Title:
Branch:
Files changed:
Acceptance criteria:      (each criterion: met / not met)
Tests executed:           (exact commands)
Test results:             (actual counts / failures)
Commit message:
Commit hash:
GitHub issue:
Pull request:
Remaining work:
```

## 9. Definition of Done (every story)

- All acceptance criteria implemented.
- Required tests written and passing (actually executed).
- Authorization verified with tests for every affected endpoint/screen.
- Lint and type checks pass.
- Code reviewed (self-review of diff + owner review on the PR).
- Documentation updated (story status, API/DB docs if changed).
- Git changes reviewed; only story files committed; no secrets.
- Meaningful commit(s) created and pushed; PR open into `develop`.
- Story status updated.

## 10. Phase completion

1. All phase stories `Done`, or explicitly reported as incomplete.
2. Run the full regression suite (backend + mobile) on `develop`.
3. Review every story commit in the phase.
4. Verify migrations: `upgrade head` → `downgrade base` → `upgrade head` on an empty database.
5. Update phase documentation and `RELEASE-PLAN.md`.
6. Open a release PR `develop` → `main`.
7. Report completed and incomplete stories.
8. **Do not start the next phase until the owner approves.**
