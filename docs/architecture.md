# Architecture

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, installable PWA |
| Frontend hosting | Cloudflare Workers static assets with single-page-app fallback |
| Backend | FastAPI (Python) in a container, API and worker from one image |
| Database, auth, files | Supabase (Postgres, Auth, private Storage) |
| Documents | pdfplumber (text and tables), pypdfium2 (page images), Tesseract (OCR), pillow-heif (HEIC), YAML issuer templates |
| CI/CD | GitHub; push to `main` deploys |

## Repository layout

```
web/                  React app
api/app/routers/      one router per area
api/app/services/     business logic (calculations, deadlines, status)
api/app/pipeline/     extraction and syllabus
api/app/worker/       job runner
api/app/agents/       phase 7
api/templates/        declarative issuer templates (phase 2)
api/tests/
scripts/              backup and restore
supabase/migrations/
docs/
samples/              real documents, never committed
```

## Request flow

The browser signs in with Supabase Auth and sends the access token to FastAPI. The backend verifies it against Supabase's signing keys, opens a transaction, and sets a restricted database role and the user's identity for that transaction, so Row Level Security applies. Queries also filter on `user_id`. Browser access to Supabase is limited to login and session.

API models are Pydantic; the OpenAPI spec generates the typed frontend client. CORS allows only the app's origin. There is a health check.

Routers: profile, documents, universities, applications, calendar, finance, checklists, agents, settings, admin, plus jobs and health.

### Database access

All app tables are in the `app` schema, which Supabase's Data API does not expose, so a signed-in user cannot reach them except through the backend. The backend logs in as `portal_api`, which has no rights of its own. Each transaction switches to `authenticated` with the caller's claims, or to `portal_worker`, which can see only the job queue.

On each request the backend also checks that the account and session still exist, so sign-out, deletion and bans take effect before the token expires, and that a user with two-factor login has entered the code.

## Files

One private bucket, `documents`, with object paths prefixed by the user id (a database constraint enforces the prefix). It has no storage policies, so a browser cannot list, read or write it even with a valid token. Uploads go through the backend, which checks the real type, size, page count and quota before storing anything. Downloads of originals use short-lived signed links, and page images are rendered by the backend. HEIC originals are kept unchanged with a JPEG copy for viewing.

## Data model

Every user-owned table has `user_id`, timestamps and Row Level Security.

| Area | Tables |
| --- | --- |
| Account | user_profile, role, consent, usage_counter |
| Profile and education | personal_detail, education_record, subject_row, semester, academic_course, grading_scale, syllabus_section |
| Tests and experience | test_record, aps_record, experience_project |
| Documents | document, extracted_field, field_provenance |
| Universities | university, programme, programme_requirement, application, status_history, offer |
| Planning and money | task_event, task_dependency, expense, budget, exchange_rate (per user, dated, fetched from Frankfurter or typed) |
| Checklists | country_workflow_template (shared, read-only), checklist_item |
| System | job, activity_log, agent_run, approval_request |

`field_provenance` has a row for every value the user wrote or a document supplied. Extraction fills only empty fields and its own unconfirmed values; anything else is reported as a difference in `extracted_field`.

`user_profile` holds one row per user. Per-country intake lives in preferences. University, programme and application are separate entities; documents link to applications many-to-many. Owner notes and outdated flags are fields on their records.

## Background jobs

A Postgres `job` table. The worker claims rows with `FOR UPDATE SKIP LOCKED`, then processes each under that job owner's identity. Jobs run in small steps, report progress, retry with a limit and log every run. Used for OCR, syllabus splitting, exports and research.

## Syllabus

An upload to the `syllabus` slot queues a `syllabus` job. The worker reads the pages ten at a time (text layer, then OCR), cuts the text at course-code headings (`api/app/pipeline/syllabus.py`) and stores each section's original wording in `syllabus_section`. Matching to marksheet subjects is exact code first (status `auto`, shown for review), then name similarity (status `suggested`, waits for the user). A name that disagrees with a matching code is only suggested, and "Mathematics I" never matches "Mathematics II". A subject is offered to one section at a time. Anything the user decides is marked `decided` and survives splitting the file again. Deleting a subject leaves its section unmatched.

Prerequisite areas (`pipeline/areas.py`) are keyword rules over subject names and linked syllabus text. They are shown with the subject and words they came from. A programme requirement of kind `subject_area` lists them as evidence but is always "needs verification": keywords never decide eligibility.

## Credit matching

`services/curricular.py` holds the rules as pure functions on exact decimals; `services/credits.py` reads and stores. Tables: `credit_setting` (one per user), `course_fact` (per course, including confirmed topics) and `credit_rule` (one JSON document per programme, validated by `schemas_credits.CreditRules`). The topic list is `pipeline/topics.py`; unit hours are read from section text by `pipeline/units.py`; units are stored on `course_fact` only when the user edits them. `pipeline/overlap.py` finds content repeated between theory and project courses. Migrations: `20261225000000_credit_matching.sql`, `20261226000000_credit_matching_modules.sql`, `20261227000000_credit_auto_degree_ects.sql`.

## Security

- Row Level Security on every table and bucket, with automated tests for other-user and anonymous access.
- Passport number and date of birth encrypted by the application (AES-GCM, key held only in backend secrets).
- Frontend holds only the Supabase URL and publishable (anon) key. Service-role key, AI keys and other secrets are backend environment variables. The service-role key is used only for account administration, signed links and deletion.
- Sign-up protected by email verification and CAPTCHA (Cloudflare Turnstile). Needs a real email provider, as Supabase's built-in sender is for testing.
- Rate limits and quotas per user, stored in Postgres.
- Audit of uploads, replacements, approved extracted values, agent actions and approvals.
- Signed-in data is never cached by the service worker.
- Limit of the design: whoever administers the Supabase project can technically reach stored data. The privacy policy must say so.

## Deployment

- Cloudflare builds the frontend on push; other branches are not used.
- The backend host builds the container from the same repository on push to `main`.
- Migrations are applied with the Supabase CLI.
- Tests run in GitHub Actions on push.
- No preview deployments from branches or pull requests, because the project uses only `main`.
- Supabase Realtime is optional, for live updates between devices.

## Backups

The Supabase Free plan has no backups and pauses when unused, so the protection is a scheduled export of database and files to a private location the owner controls. `scripts/backup.py` does the export; see [deployment.md](deployment.md). Rehearse one restore before real documents are uploaded. Check current plan terms when choosing.

## Recommended choices for open items

| Item | Recommendation |
| --- | --- |
| Backend host | Render free web service, with the job worker inside the API process (to be built before deploying). The owner uses free services only |
| Exchange rates | Frankfurter v2 (central bank reference rates, same day) |
| Upload limit | 20 MB per file, adjustable |
| AI provider | Decide at phase 7; must have a free option |
