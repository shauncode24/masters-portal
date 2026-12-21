# Ascendence — Master's Application Portal

One place to run a whole Master's journey to the **US or Germany**, from entering your marks to leaving the country. It is multi-user with open sign-up, but built first for its owner. It works on desktop and installs on a phone as an app (PWA).

**Status:** built, tested locally and deployed. Current phase and open items: [progress](docs/progress.md).

## Contents

1. [What it does](#what-it-does)
2. [Tech stack](#tech-stack)
3. [Repository layout](#repository-layout)
4. [Run it on your computer](#run-it-on-your-computer)
5. [Developing without Docker](#developing-without-docker)
6. [Configuration (`.env`)](#configuration-env)
7. [Tests and checks](#tests-and-checks)
8. [Deploying (free services)](#deploying-free-services)
9. [Running the worker on your computer (manual worker)](#running-the-worker-on-your-computer-manual-worker)
10. [Backups and restore](#backups-and-restore)
11. [Accounts, admin and AI](#accounts-admin-and-ai)
12. [Demo accounts](#demo-accounts)
13. [Conventions](#conventions)
14. [Documentation index](#documentation-index)
15. [Troubleshooting](#troubleshooting)

## What it does

- **Profile and documents:** personal details, 10th, 12th and B.Tech marksheets, test scores, APS, SOP and letters, experience and projects. Passport number and date of birth are encrypted.
- **Reading documents:** text layer or OCR (Tesseract) plus YAML issuer templates. Only a few layouts are read automatically (Somaiya grade card, CBSE class 12, Cambridge IGCSE, IELTS, GRE, DMAT); other files are kept and filled in by hand. Extraction never overwrites a value you confirmed.
- **Syllabus:** upload a syllabus, it is split by course and matched to your marksheet subjects. Codes match first; weaker matches wait for you.
- **Universities and applications:** programmes, requirements, per-programme checklists, recommenders, funding, fit, offers, history, eligibility and grade conversion.
- **German credit matching:** ECTS conversion and topic coverage, with every rule typed by you (German mode only).
- **Calendar and tasks:** deadlines and to-dos that follow real state and close or reopen themselves.
- **Finance:** expenses, budgets, receipts and exchange rates (Frankfurter, or typed) in INR, USD and EUR.
- **Visa and pre-departure** checklists.
- **Copilot:** an optional AI assistant (Groq free tier), off unless an admin switches it on for an account.
- **US / Germany toggle:** strict. The other country is invisible everywhere and enforced on the server; its data is kept.
- **Search, dashboard, export (zip with files), account deletion, light and dark theme.**

Calculations, dates and status changes are deterministic, tested code, never an LLM. Extraction is OCR and rules only.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, installable PWA |
| Frontend hosting | Cloudflare Workers (static assets, single-page-app fallback) |
| Backend | FastAPI (Python 3.14) in a container; API and worker are one image |
| Database, auth, files | Supabase (Postgres, Auth, private Storage) |
| Documents | pdfplumber, pypdfium2, Tesseract, pillow-heif, numpy, YAML templates |
| AI (optional) | Groq (free tier) |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |

All business logic is in the backend. The browser talks to Supabase only for login and session, and sends its token to FastAPI, which applies Row Level Security for each request. Details: [architecture](docs/architecture.md).

## Repository layout

```
web/                    React app (src/pages, src/components, src/lib, src/styles/theme.css)
api/app/routers/        one router per area
api/app/services/       business logic (eligibility, credits, finance, automation…)
api/app/pipeline/       OCR, templates, syllabus, topics
api/app/worker/         background job runner
api/app/agents/         Copilot (Groq)
api/templates/          issuer templates (YAML)
api/tests/              API tests
supabase/migrations/    database schema, applied in order
scripts/                backup, restore, hosted worker, demo data
docs/                   specification, plans, architecture, design, deployment
samples/                your real documents (ignored by Git, never committed)
backups/                local backups (ignored by Git)
run.cmd                 start the whole app locally
run-worker.cmd          run the worker against the hosted app
compose.yaml            local Docker setup (api, worker, web)
.env.example            all settings, documented
```

## Run it on your computer

Needs **Docker Desktop** and **Node 22.12 or later**.

**First time only**

1. Copy `.env.example` to `.env` (one file for the backend, web app and backup scripts).
2. Run `npx supabase@3.6.0 start`.
3. Fill in the keys printed by `npx supabase@3.6.0 status -o env`.
4. Generate `FIELD_ENCRYPTION_KEY` (the command is in `.env.example`) and **copy it into your password manager**. Backups do not contain it, and without it passport numbers and dates of birth cannot be read back.

**Every time**

```
.\run
```

This starts Supabase, applies new migrations, runs the API and worker in Docker and the web app on your computer.

| What | Where |
| --- | --- |
| The app | http://localhost:5173 (reloads when you save a file in `web/src`) |
| Emails it would send | http://127.0.0.1:54324 |

Changes to the API need `.\run` again. Press Ctrl+C to stop; Supabase keeps running until `npx supabase@3.6.0 stop`.

`.\run built` builds the web app too and runs everything in Docker, as when deployed. It does not reload, and an installed or visited copy may show an older version until you clear site data.

> **Never** run `supabase db reset`, add `--no-backup` to a stop, or delete the Docker volumes. That erases your data.

## Developing without Docker

For code changes that reload by themselves. Also needs **Python 3.14** and **Tesseract** (on the `PATH`, or set `TESSERACT_CMD`).

First time:

```
cd api && py -m venv .venv && .venv\Scripts\pip install -r requirements-dev.txt
cd ..\web && npm ci
```

Then `npx supabase@3.6.0 start` (and `npx supabase@3.6.0 migration up` after pulling new migrations), and each of these in its own terminal:

| Folder | Command |
| --- | --- |
| `api` | `.venv\Scripts\python -m uvicorn app.asgi:app --reload --port 8000` |
| `api` | `.venv\Scripts\python -m app.worker` |
| `web` | `npm run dev` |

## Configuration (`.env`)

Copy `.env.example` to `.env`; Git ignores it. Never commit real values. Only names starting `VITE_` reach the browser, so never give a secret that prefix.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Backend database login. Always the restricted `portal_api` role, never `postgres` |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SECRET_KEY` | Service-role key (account deletion, signed links, stored files) |
| `FIELD_ENCRYPTION_KEY` | Encrypts passport number and date of birth |
| `ALLOWED_ORIGINS` | Origins allowed to call the API (CORS) |
| `ENVIRONMENT` | `production` turns off the interactive API docs |
| `RUN_WORKER` | `true` runs the background worker inside the API process (hosts with no second process) |
| `GROQ_API_KEY` | Free key from console.groq.com. Empty switches AI off. Never add a payment card |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_URL`, `VITE_TURNSTILE_SITE_KEY` | Public web app settings |
| `BACKUP_*` | Backup folder, password, retention and owner connection (see [Backups](#backups-and-restore)) |
| `RESTORE_*` | The empty project to restore into |

Optional settings with defaults (add only to change): `RATE_LIMIT_PER_MINUTE` (120), `BACKUP_KEEP` (30), `UPLOAD_LIMIT_MB` (20), `STORAGE_QUOTA_MB` (500), `AI_DAILY_LIMIT` (60), `TESSERACT_CMD`.

`.env.production` holds the **hosted** backend values for the manual worker; it is also ignored by Git.

## Tests and checks

| Folder | Command |
| --- | --- |
| `api` | `.venv\Scripts\python -m pytest` (needs local Supabase running; stop the hosted/Docker worker first, or it takes jobs from the test database) |
| `web` | `npm test`, `npm run typecheck`, `npm run check:colors`, `npm run build` |

Some web tests can time out at the default limit when the computer is busy; rerun them.

After changing the API, regenerate the typed client:

1. In `api`, run `.venv\Scripts\python -m app.openapi > ..\web\openapi.json` (in **Command Prompt**, so the file stays UTF-8).
2. In `web`, run `npm run gen:api`.

## Deploying (free services)

Only free services are used. Full steps: [deployment.md](docs/deployment.md).

| Part | Host | Notes |
| --- | --- | --- |
| Database, auth, files | Supabase Free | Region near you, same as the backend (Singapore from India). Pauses after a week unused and has **no backups of its own** |
| Backend (API, optionally worker) | Render free web service | Build from `api/Dockerfile`, health check `/api/health`. Set `RUN_WORKER=true` |
| Frontend | Cloudflare Workers | Root `web`, build `npm run build`, deploy `npx wrangler deploy`, production branch `main` |
| Bot protection | Cloudflare Turnstile | Needs the site key (web) and secret key (Supabase) |

Outline:

1. **Supabase:** create the project, then `npx supabase@3.6.0 login`, `link --project-ref <ref>`, `db push --remote`. Do **not** run `config push`. Set a long random password for the `portal_api` role. Auth: sign-up on, confirm email **off**, minimum password length 10, MFA off, Turnstile on. The backend accepts only asymmetric JWT keys (ES256 or RS256). The `app` schema must not be exposed in the Data API.
2. **Backend:** set `DATABASE_URL` (session pooler string, user `portal_api.<ref>`), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `FIELD_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`, `ENVIRONMENT=production` and `RUN_WORKER=true`. Give the process at least 512 MB; a free host with a tiny CPU reads scans slowly.
3. **Frontend:** connect the repository and set the `VITE_*` build variables.
4. **Keep it awake:** a free host that sleeps runs no background jobs. A free uptime monitor calling `/api/health` keeps it awake (check the host's terms).

The app sends no email: no verification, password reset or reminders.

## Running the worker on your computer (manual worker)

The free host reads scans slowly. For a big upload session you can run the **background worker on your own computer** against the hosted database and storage, which is much faster.

**One-time setup**

1. Install Tesseract and create `api\.venv` (see [Developing without Docker](#developing-without-docker)). Docker is not needed.
2. Create `.env.production` in the repository root with the hosted backend values:

   ```
   DATABASE_URL=...            # exact value from Render (check for stray characters)
   SUPABASE_URL=...
   SUPABASE_SECRET_KEY=...
   FIELD_ENCRYPTION_KEY=...    # the SAME key the hosted app uses
   ALLOWED_ORIGINS=...
   ```

   All five are required; the script stops and names any that are missing. The file is ignored by Git.
3. Test the connection: `.\run-worker --check` (prints "Connected to the hosted database.").

**Each upload session**

1. On Render, set **`RUN_WORKER=false`**. Otherwise the host takes some jobs too.
2. Start the worker: `.\run-worker`. It works through the hosted queue until you press Ctrl+C.
3. Upload your documents in the hosted app and wait for them to be read.
4. Stop the worker with Ctrl+C.
5. On Render, set **`RUN_WORKER=true`** again.

> While `RUN_WORKER=false` and your worker is not running, uploads and other background jobs (OCR, syllabus splitting, exports) simply **wait** until a worker runs. Don't forget step 5.

`run-worker.cmd` runs `scripts\hosted_worker.py`, which loads `.env.production`, clears the local Supabase internal URL, and starts the same worker as `python -m app.worker`.

## Backups and restore

Supabase Free keeps no backups, so take your own. `scripts/backup.py` copies accounts, app data and stored files to a folder you choose and keeps the newest 30.

1. In `.env`, set the `BACKUP_*` values. Use the owner (`postgres`) connection string, not `portal_api`. With no settings it backs up the local app into `./backups`.
2. Set `BACKUP_PASSWORD` so each backup is one encrypted file (`backup-<time>.enc`). Keep that password in your password manager: without it a backup cannot be opened. Without a password the copy is a plain folder of personal data.
3. Set `BACKUP_DIR` to a folder on another drive or a different cloud account, so one lost disk or account does not take both copies.
4. Run once: `api\.venv\Scripts\python scripts\backup.py` (needs Docker running, or PostgreSQL 17 client tools).
5. Schedule it daily: `.\scripts\schedule-backup.ps1`. A run missed while the computer was off happens at the next start.

**Restore**

1. Create an empty Supabase project and apply the schema (`db push --remote`).
2. Fill in the `RESTORE_*` values in `.env`.
3. Run `api\.venv\Scripts\python scripts\restore.py <backup file or folder>`.
4. Set the `portal_api` password and the Auth settings again, and point the hosts at the new project. Keep the same `FIELD_ENCRYPTION_KEY`.

Users sign in again after a restore; passwords keep working. The restore has been rehearsed on the local stack only; rehearse it once against a second hosted project before relying on it.

## Accounts, admin and AI

Create your account with "Create an account" in the app. Administrators can only be made in the Supabase SQL editor:

```sql
update app.role set role = 'admin'
where user_id = (select id from auth.users where email = '...');
```

An admin switches AI on or off per account on the Admin screen, or with:

```sql
update app.role set ai_enabled = true
where user_id = (select id from auth.users where email = '...');
```

There is no emailed password reset. To set a forgotten password:

```sql
update auth.users
set encrypted_password = extensions.crypt('new password', extensions.gen_salt('bf'))
where email = '...';
```

**Copilot (optional):** create a free Groq account and key, put it in `.env` as `GROQ_API_KEY`, switch on Zero Data Retention in Groq's Data Controls before using real data, and make your account admin.

## Demo accounts

Invented data for trying the app (run against the local app):

| Script | Account |
| --- | --- |
| `scripts\demo_full.py` | `demo.full@example.com`: full profile, 7 US and 6 German programmes, finance, visa, tasks (takes a few minutes because of rate limits) |
| `scripts\demo_germany.py` | `demo.germany@example.com`: German credit matching |
| `scripts\demo_user.py` | a basic demo user |

Run with `api\.venv\Scripts\python scripts\<name>.py`.

## Conventions

- Work on `main`; no extra branches. Commits are made by hand.
- **Colours live only in** [theme.css](web/src/styles/theme.css). No hex, rgb, hsl, named or Tailwind palette colours anywhere else (`npm run check:colors` enforces it). Edit that file to change the theme.
- Every user-owned table and bucket has Row Level Security and a test proving another user reads nothing.
- Secrets never enter the repository or the frontend bundle. Real documents and personal data are never committed (`samples/` is ignored; test fixtures are synthetic).
- Schema changes are Supabase migrations in `supabase/migrations/`.
- Never overwrite a user-confirmed value automatically.
- Do not commit `supabase/snippets/` (Studio's saved SQL may contain your email).
- Free services only: no paid tiers or APIs.

## Documentation index

| File | Contents |
| --- | --- |
| [progress.md](docs/progress.md) | Current phase, what is done, open decisions |
| [specification.md](docs/specification.md) | What the app must do |
| [implementation-plan.md](docs/implementation-plan.md) | Phases, tasks, gates |
| [architecture.md](docs/architecture.md) | Stack, data model, security, jobs, deployment |
| [design.md](docs/design.md) | Screens, layout, visual design |
| [deployment.md](docs/deployment.md) | Hosting, worker, backups, restore |
| [owner-actions.md](docs/owner-actions.md) | Your to-do list |
| [connectivity-plan.md](docs/connectivity-plan.md) | How data entered once is used everywhere |
| [german-credit-matching-plan.md](docs/german-credit-matching-plan.md) | ECTS and topic matching |
| [copilot-plan.md](docs/copilot-plan.md) | The AI assistant |
| [ui-audit-plan.md](docs/ui-audit-plan.md), [audit-2026-12-18.md](docs/audit-2026-12-18.md) | Audits |
| [programme-page-content.md](docs/programme-page-content.md) | Everything the programme page shows |

## Troubleshooting

- **Port 54322 refused / database unreachable:** Windows may have reserved Supabase's ports. In an Administrator PowerShell: `net stop winnat`, then `netsh int ipv4 add excludedportrange protocol=tcp startport=54320 numberofports=10`, then `net start winnat`. Then `npx supabase@3.6.0 stop` and `.\run`.
- **`.env is missing`:** copy `.env.example` to `.env` (see [Run it on your computer](#run-it-on-your-computer)).
- **"Another program is using port 5173":** close a running `npm run dev` or `npm run preview`, then run again.
- **Docker not running:** `.\run` tries to start Docker Desktop and waits up to a few minutes.
- **`.\run-worker` says `.env.production is missing: …`:** fill in the named values (all five are needed).
- **Uploads stay "waiting" on the hosted app:** no worker is running. Either set `RUN_WORKER=true` on the host or start `.\run-worker`.
- **A test fails because jobs vanish:** a worker (Docker or hosted) is taking jobs from the same database; stop it and rerun.
- **Passport number unreadable:** the `FIELD_ENCRYPTION_KEY` differs from the one that encrypted it.
