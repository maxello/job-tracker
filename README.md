# Job Tracker

A web app to track job applications: statuses, notes and a full history of status changes, with AI that fills in the form from a pasted job posting.

Live demo: https://job-tracker-rho-gules.vercel.app

## Demo

https://github.com/user-attachments/assets/0ff474df-96e2-4204-af72-9190b7de7662

## Screenshots

![Application list with filters; "Show archived" is on, so an archived application shows](docs/screenshots/list.png)
_List with search and filters. "Show archived" is on, so an archived application shows._

![Kanban board](docs/screenshots/board.png)
_Kanban board: move cards between columns with drag-and-drop._

![New application form with the AI job posting parser](docs/screenshots/new-application.png)
_New application form with the AI job posting parser._

![Application detail page with status history](docs/screenshots/detail-history.png)
_Detail page with the status history._

<img src="docs/screenshots/list-mobile-dark.png" alt="Application list on mobile, dark theme" width="320">

_Mobile, dark theme._

## Features

- Sign up and sign in with email and password (database sessions, rate-limited)
- Create, edit and delete applications: company, role, job URL, location, level, stack, salary, notes
- Five statuses (Wishlist, Applied, Interview, Offer, Rejected) with a timestamped history of every change
- Kanban board by status, with drag-and-drop between columns
- Search by company or role, filter by status and last updated date range
- Archive applications to hide them from the list and board without losing their history
- AI job posting parsing: paste a posting and the Claude API fills in the form
- Per-user data isolation: every query is scoped to the signed-in user

## Tech stack

- Next.js 16, React 19, TypeScript
- Prisma 7 + PostgreSQL (Neon)
- Better Auth, Zod
- Tailwind CSS 4
- Vitest, Playwright
- Anthropic SDK (Claude API)
- Deployed on Vercel, CI on GitHub Actions

## How I built it with an AI agent

I built it with Claude Code. [SPEC.md](SPEC.md) was the source of truth. Every feature had a reviewed plan before any code, and every test had to be seen failing before it counted. Independent reviewer subagents checked the work, and hooks and CI checked it automatically.

- 362 commits on `main`, 91 merged PRs (measured on 2026-11-29)
- Independent reviewers, 9 PRs (#53–#62): 17 real findings, 0 false positives in the final review rounds (counted per PR during the work)

What didn't work: rules that lived only in text, with nothing to check them, kept being broken. Full write-up: [docs/case-study.md](docs/case-study.md).

## Running locally

```sh
npm install
cp .env.example .env    # then fill it in, following the comments in .env.example
npx prisma migrate deploy
npm run dev             # http://localhost:3000
```

## Running tests

```sh
npm test                # unit tests
npm run test:db         # database tests
npx playwright install chromium   # once, before the first e2e run
npm run e2e             # end-to-end tests (Playwright)
```

`npm run test:db` and `npm run e2e` need a `.env.test` file with 3 keys:

- `DATABASE_URL`: a PostgreSQL database named `job_tracker_e2e`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL=http://localhost:3100` (e2e binds port 3100)

The guard in `e2e/env.ts` refuses any other database or URL. Don't run `test:db` and `e2e` at the same time: they share the database.

`npm run eval` calls the real, paid Claude API.

## Specification

[SPEC.md](SPEC.md) is the full product spec and decision log.

---

© 2026 maxello. All rights reserved.
