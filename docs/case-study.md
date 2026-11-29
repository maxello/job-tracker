# Case study: building Job Tracker with an AI coding agent

A full-stack app built and deployed with Claude Code. This is what kept the
agent's work reliable, and what didn't work.

## Problem

Job Tracker is a web app for job applications: statuses, notes, a timestamped
history of every status change, a kanban board, and AI that fills in the form
from a pasted job posting. It starts from the problem stated in
[SPEC.md](../SPEC.md): applications kept in spreadsheets and notes lose their
status, there is no history of when things changed, and copying details from a
posting by hand is tedious.

## Approach

- [SPEC.md](../SPEC.md) is the source of truth: user stories with acceptance
  criteria, cross-feature invariants and a decision log. The work went
  milestone by milestone (M1–M8), and later milestones stayed out of scope.
- Every feature started with a plan, reviewed before any code was written.
- TDD: tests first, a red run, then the implementation.
- Independent reviewer subagents (spec, plan, code, security) with read-only
  tools.
- Hooks: format and lint after every edit, no writes to migrations, no access
  to secret env files, and no ending a turn while typecheck or unit tests fail.
- CI on GitHub Actions (checks, database tests, e2e) is required to merge.
  Deploys go to Vercel, with Neon Postgres.

## Six lessons

### 1. Reasoning is not measurement

A plan, a review verdict or a sentence in the docs is a hypothesis until a run,
a reproduction or the library's source confirms it. At first the agent counted
Better Auth's built-in rate limiter as an advantage. The source of the
installed version showed that the limiter runs only in the library's HTTP
router, so it does not apply to `auth.api` calls from Server Actions, and every
form here signs in that way. The limits had to be built in the app. A smaller
example: an estimate said a heading change would add 16px to the layout. The
measurement showed 2px.

### 2. A green test proves nothing until you have seen it fail

The spec claimed that the status filter works without JavaScript. The test
written for that claim failed on its first run: without JavaScript the page
shows only the loading skeleton. Nobody had noticed. CI got the same treatment: a draft PR
([#74](https://github.com/maxello/job-tracker/pull/74)) broke the code in 3
deliberate ways, and each break failed its own step (unit tests, database
tests, build). The same proof found a real gap: removing the `userId` filter
from `getApplication` was caught by no unit test, because a mock doesn't run
the `where` clause. A database test now covers it
([#75](https://github.com/maxello/job-tracker/pull/75)).

### 3. An independent reviewer with clean context finds what the writer can't

A reviewer that sees the writer's explanations picks up the writer's blind
spots. Counted per PR during the work: across 9 PRs (#53–#62), independent
reviewers found 17 real findings, with 0 false positives in the final review
rounds. In one comparison on the search feature
([#53](https://github.com/maxello/job-tracker/pull/53)), a reviewer subagent
that could see the writer's HEAD found 1 of 5 known issues, and the same
reviewer on a clean worktree found 3 of 5. The spec-reviewer's questions were
real gaps in 24 of 24 cases. The plan-reviewer found 21 real issues with 1
false positive (#68–#70). Isolation is about the environment, not only the
input: a worktree still leaks commit messages through `.git`.

### 4. A guarantee beats a request

CLAUDE.md explains why. A skill adds know-how when a task needs it. A hook
enforces. `/goal` checks the end state of one task. On day 1, asked to fix the
spec, the agent quietly made product decisions: field length limits, 20 parses
a day, eval thresholds. A CLAUDE.md rule now requires every plan to list
assumptions and product decisions separately. In the plan for the AI parsing
spec, the writer listed 10 of them, including a real question I had missed.
But a rule that lives only in text doesn't hold: "name deviations from the plan
before coding" was in the feature skill and still failed 4 times in one week.
The fix was a mechanical comparison of the diff with the plan.

### 5. Testing an LLM feature

The parser has an eval: 15 job postings (one carrying a prompt injection) and 2
non-postings. The labels were frozen before the baseline, and the criteria for
keeping or rolling back a change were written before the first run. The
`stack` field scored 68.9% on Haiku and was recorded as a miss, though it was
one match short of the target. After one prompt revision it scored 84.4%.
Sonnet with the same prompt scored 46.7% at about 20 times the cost, so the app
stays on Haiku. An average hides regressions: `salaryMin` scored 86.7% before
and after the revision, but the list of mismatches showed a new error (a
monthly "from X" salary was no longer converted to a yearly figure). The prompt
was tuned and measured on the same set, so the result may be optimistic. No
injected value showed up in 15 runs, but that isn't proof. Permissions limit
the damage, the prompt doesn't: the model has no tools and no secrets, its
output goes through validation, and a person reviews the fields and presses
Save.

### 6. Irreversible or outward steps need an explicit gate

Destructive database steps had a gate from week 2: the target, a row count,
the exact command and an explicit "yes". The first deploy had no such gate.
Vercel makes a project's first deployment a production deployment, even from
another branch. Pushing a docs-only PR
([#91](https://github.com/maxello/job-tracker/pull/91)) became the production
deploy and applied 4 migrations to the empty production database without
approval. There was no harm (0 rows in every table), and the rule is now in the
SPEC.md decision log. Two things changed afterwards. Before the first
outward step in a new service, check how that service treats the first run.
Check where each secret points (project and branch) when you enter it, because
the build log shows that only after the migrations have run. The deployment was
kept, since deleting every deployment would make the next one "first" again.

## What didn't work

- The agent made product decisions silently until plans had to list
  assumptions separately.
- Rules that lived only in text: "name deviations before coding" failed 4 times
  in one week, until a mechanical check replaced it.
- The eval prompt was tuned and measured on the same set, so its scores may be
  optimistic.
- The first deploy went to production and migrated the production database
  without approval.

## Numbers

| What                                                  | Value                                                                      | Status                         |
| ----------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------ |
| Commits on `main` / merged PRs                        | 362 / 91                                                                   | measured on 2026-11-29         |
| Tests                                                 | 751 unit, 46 database, 169 e2e in 23 files                                 | measured on 2026-11-29         |
| Eval, `stack` field                                   | Haiku 68.9% → 84.4% after one prompt revision; Sonnet 46.7%                | measured on 2026-11-24         |
| Cost per eval run                                     | $0.0142 (baseline) / $0.0165 (v2); Sonnet $0.2839; all 5 eval runs ≈ $0.33 | measured on 2026-11-24         |
| Independent reviewers, 9 PRs (#53–#62)                | 17 real findings, 0 false positives in the final review rounds             | counted per PR during the work |
| Reviewer that saw the writer's HEAD vs clean worktree | 1 of 5 vs 3 of 5 known issues                                              | counted per PR during the work |
| Plan-reviewer (#68–#70)                               | 21 real / 1 false positive                                                 | counted per PR during the work |
| Spec-reviewer                                         | 24 of 24 questions were real gaps                                          | counted per PR during the work |
