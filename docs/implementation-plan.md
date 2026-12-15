# Implementation plan

Each phase ships to the live site and ends at a gate. Tick tasks as they are done. "Spec §" refers to [specification.md](specification.md).

## Phase 0: accounts and setup (owner)

- [x] GitHub repository connected to this folder
- [ ] Supabase project (choose plan)
- [ ] Cloudflare account
- [ ] Backend host account
- [ ] Email provider for sign-up mail; Turnstile keys
- [x] Local tools: Node, Python, Docker, Tesseract, Supabase CLI (run through `npx`)

**Gate:** accounts exist and keys are stored outside the repository.

## Phase 1: foundation (spec §2, §3, §14, §15)

- [x] `web/`, `api/`, `supabase/` skeletons, `.env.example`, tests in GitHub Actions
- [x] First migration: user_profile, role, consent, usage_counter, job, activity_log, with RLS
- [x] Auth: sign-up, verification, login, magic link, reset, TOTP, bot protection
- [x] FastAPI: token check, per-request identity, health check, CORS, rate limit, typed client
- [x] Job table and worker
- [x] App shell: navigation, country toggle, light and dark, empty screens, using `web/src/styles/theme.css`
- [x] Check in GitHub Actions that fails on colour values outside `theme.css`; generate manifest and meta colours from it
- [x] PWA: manifest, icons, service worker, offline message, install hint
- [x] Settings: account and security; export and account deletion
- [ ] Deploy frontend and backend from `main` (ready; needs the accounts, see [deployment.md](deployment.md))
- [ ] Backups, scheduled export, restore rehearsal (scripts written and rehearsed locally; schedule and live rehearsal pending)

**Gate:** installs on the phone; isolation tests pass; a restore has worked. Public sign-up stays switched off until the launch gate below.

**Gate status:** isolation tests pass and a restore has worked on the local stack. Installing on the phone waits for deployment.

## Phase 2: profile, documents, marks (spec §4, §5, §6)

- [x] Profile tables and onboarding with all sections
- [x] Encrypted passport fields
- [x] Private storage, upload with camera, HEIC conversion, limits, audit
- [x] Percentage rules, semester GPA, CGPA, grading scale, mismatch flags (tests first)
- [x] Pipeline: text layer, OCR, tables, classification, templates, validation
- [x] Review form with provenance; manual and box-to-read fallback
- [ ] Templates from the owner's real samples (waiting for files in `samples/`)
- [x] Missing-upload overview

**Gate:** measure accuracy on the owner's documents. If OCR is not good enough for a document type, propose AI for that type and get approval. Onboarding works with and without files.

**Gate status:** onboarding works with and without files (synthetic ones, locally). Accuracy is unmeasured until the samples and templates exist.

## Phase 3: universities, applications, calendar (spec §8, §9)

- [x] University, programme and requirement records; search and filters
- [x] Sources, verification dates, recheck flags
- [x] Comparison and eligibility labels
- [x] Application pipeline, status history, offers
- [x] Missing-document check
- [x] Tasks, recurrence, dependencies, backward timelines
- [x] Month, week, agenda; filters; reminders with timezones
- [x] Dashboard and global search

**Gate:** the owner's real shortlist and deadlines are tracked end to end.

**Gate status:** built and tested locally with invented data. Waiting for the owner to enter the real shortlist.

## Phase 4: finance (spec §10)

- [x] Expenses, recurrence, links, receipts
- [x] Budgets and totals
- [x] Exchange rates stored with dates (Frankfurter, fetched automatically)
- [x] Missing-cost flags; dashboard summary

Built beyond the plan: period selector, month chart, insights, payments list with Mark paid, calendar and dashboard links, starter costs, fee import, programme cost comparison.

**Gate:** totals verified by hand in all three currencies.

## Phase 5: syllabus (spec §7)

- [x] Upload and split job
- [x] Matching and confirmation screen
- [x] Expandable view, gap flags
- [x] Keyword-based prerequisite suggestions; use syllabus in academic fit

Built beyond the plan: a "Subject area" programme requirement that lists the suggested subjects as evidence, and a syllabus line on every saved subject row of the B.Tech tab.

**Gate:** the owner's syllabus is matched and checked.

**Gate status:** built and tested locally with invented text. Waiting for the owner's real syllabus.

## Phase 6: visa, relocation, arrival (spec §11)

- [ ] Germany and US checklist templates with sources
- [ ] Items with status, dates, attachments, custom items
- [ ] Relocation workspace; calendar and finance links

**Gate:** both checklists reviewed against current official pages.

## Launch gate: opening sign-up to others

- [ ] Privacy policy, consent, retention rules published
- [ ] Quotas, rate limits and bot protection tested (include limiting requests that carry invalid tokens)
- [ ] Admin screen
- [ ] Security review and isolation tests pass

## Phase 7: AI agents (spec §12)

- [ ] Choose provider and spend cap; decide whether other users get AI
- [ ] Internal tools, audit, approvals
- [ ] Orchestrator and Copilot screen
- [ ] Research (pending-review results), Document, Planning, Application agents

**Gate:** answers cite records; sensitive actions cannot run without approval.

## Phase 8: later additions (spec §13)

- [ ] Gmail and Communication agent
- [ ] Application workspace, bundles, uni-assist and VPD, submission tracking, optional browser automation
- [ ] Weighted offer comparison
- [ ] Google Calendar, web push, cloud storage, currency data
- [ ] Semantic search if needed

## Timing note

If the target is a 2027 intake, many deadlines fall in the coming months. Phase 3 can be moved ahead of phase 2's extraction work if the owner needs tracking sooner.
