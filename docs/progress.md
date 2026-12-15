# Progress

Update this after any task that changes something.

## Current state (15 December 2026)

**Phase 5 (syllabus) built, not committed (15 December 2026).** Migration `20261217000000_syllabus.sql` (`syllabus_section`; unique `(id, user_id)` on `academic_course`; requirement kind `subject_area` with a `subject_area` column). Backend: `pipeline/syllabus.py` (split and match), `pipeline/areas.py` (keyword areas), `services/syllabus.py`, `routers/syllabus.py`, a `syllabus` worker job started by every upload to the syllabus slot (and by "Split again"), `Facts.areas` in `services/eligibility.py`. Web: the Syllabus tab (files, check the matches, subjects with expandable text and "No syllabus" flags, prerequisite areas), a syllabus line on each saved subject row of the B.Tech tab, and a "Subject area" requirement in the programme form. Rules: a code match is shown for review, anything weaker waits for confirmation, nothing is linked silently; decided sections survive a re-split; keyword areas never decide eligibility. Checked: 14 syllabus tests, web test, typecheck, colour check. Not checked: the owner's real syllabus (gate), a scanned (OCR) syllabus, long files, a real phone.

**Phase 4 (finance) built, not committed (15 December 2026).** Migration `20261216010000_finance.sql` (expense, budget, exchange_rate; RLS; in export; isolation seeded). Backend: `services/finance.py`, `services/rates.py` (Frankfurter client, dated lookup, per-user store), `routers/finance.py`. Web: `/finance` with Overview, Expenses, Budgets, Programmes, Rates, and a real budget card on the dashboard. Rules: nothing converts without a stored rate; amounts left empty are flagged, never guessed; a paid expense keeps the rate of its payment date; typed rates are never overwritten by fetched ones; receipts use document slot `receipt:<id>`; starter costs carry no amounts. Due or planned payments show in the calendar and overdue ones in dashboard attention. Checked: 13 finance tests, typecheck, 29 web tests, colour check, Edge screenshots (desktop, 360 px, dark). Not checked: totals by hand (gate), real phone, Frankfurter outage in the browser.

**Phase 1 is built and pushed (`a21043e`), not deployed. Phase 2 is built, tested on the local stack and committed and pushed (`c9df645`). Its templates and accuracy gate wait for the owner's samples.**

Phase 1 (done): database with Row Level Security, sign-in and account features, job worker, app shell, installable PWA, CI, deployment and backup scripts.

Phase 2 (done):

- Profile with all eleven sections, guided setup that resumes, completeness and missing-upload overview.
- Uploads (camera or file; PDF, JPEG, PNG, WebP, HEIC), replace, older versions, delete, download, 20 MB per file and 500 MB per user.
- Passport number and date of birth encrypted.
- Percentage rules, SGPA, CGPA, grading scale and mismatch flags.
- Extraction: text layer or OCR, YAML templates, validation, provenance chips, confirm, never overwrites settled values. Box-to-read for everything else.
- Export is now a zip with the files; account deletion removes them.

**UI redesigned from the owner's screenshots (15 December 2026), not committed.** Every existing page uses the new layout, with a light/dark button, search over your own profile (`/search`), an upload overview (`/profile/uploads`), drag and drop, and the name "Departure". Colours and the Inter font are unchanged. Unbuilt areas are still placeholders, and dashboard cards for them say so. Checked: typecheck, 29 web tests, colour check, build, and Edge screenshots with made-up data (desktop and 360 px). Not checked: the new screens against the real backend or on a real phone.

**Dashboard and sidebar redone a second time** from the owner's "Masterfile" screenshot (smaller type, serif headings, review queue, country switch in the top bar). Needs attention and Coming up use real profile data (flags, unconfirmed values, missing uploads, test and passport dates). Pipeline shows zeros until the university tracker exists.

**Profile page restyled (all tabs)** from the owner's screenshots, with the dashboard's header and full-width rules. B.Tech, Tests, APS, Experience, Projects, Preferences and Uploads follow the same row style. SOP and LOR are now separate tabs (frontend only; backend keeps one `letters` section, dashboard still counts 11 sections). Not verified: the real Docker stack and a real phone.

**Profile tabs split into cards.** Every part of a tab (Result, Details, Subjects, each test, each semester, Identity, Contact, Passport and so on) is its own card with a title; long ones fold away. Inputs are 14 px on desktop. The marks on 10th, 12th and B.Tech are three tiles (computed, printed, check). B.Tech order is CGPA, degree details, grade scale, semesters; an open semester or test is tinted with an accent edge. The upload that fills a tab ("Fill from your ... marksheet") is now the first card on 10th, 12th, APS, each semester and each test.

**Reading documents (OCR).** The backend reads uploads on school10, school12, semester, test and APS slots (text layer, then OCR, then YAML templates; values are marked as read and never overwrite confirmed ones). **No templates exist yet, so nothing fills automatically**: the upload says "not read automatically yet" and you can box an area in the viewer to read just that. Next step: write templates for the 10th, 12th and semester 1 marksheets from `samples/`. Passport, syllabus, SOP, LOR and experience files are stored only (no reader is planned for them in the spec).

**Demo user.** `api\.venv\Scripts\python scripts\demo_user.py` creates (or resets) a fully filled, invented profile through the running API: `demo.student@example.com` / `Demo-Pass-2027!`. Every section, test, role, project and upload slot is filled; semester 5 is printed wrongly on purpose to show the mismatch state. It refuses to run against anything but a local Supabase.

Left out because they need backend work: City and Teaching language fields, linking a SOP or LOR to an application (phase 3).

Verified locally before the redesign: 203 backend tests, 28 web tests, colour check, typecheck, build, the API image with OCR on Linux, and a browser run in Edge (desktop and 360 px, light and dark) from sign-in through upload, reading, editing, export and account deletion.

Not verified: anything with a real document, the CI workflow changes (run on the next push), the GitHub Actions run for `a21043e`, a real phone camera, and anything hosted.

**No templates exist yet** (`api/templates/`), so no real document is read automatically.

Settings live in one `.env` at the repository root (template: `.env.example`), read by the backend, web app, backup scripts and CI. Only `VITE_` names reach the browser.

## Next

1. Owner: check the Actions run for the latest push.
2. Owner: put sample documents in `samples/`; then write templates and measure accuracy (phase 2 gate).
3. Owner: enter the real shortlist and deadlines (phase 3 gate).
4. Deployment is postponed by the owner; phase 1's gate stays open until then.
5. Samples for the 10th, 12th and semester 1 marksheets are in `samples/`, so templates for them can be written now.
6. `.\run` starts the whole app in Docker (`compose.yaml`); checked end to end on 15 December 2026.

## Notes for later phases

- A new user-owned table goes in `USER_TABLES` in `api/app/services/export.py`; a test fails otherwise.
- Phase 3: link SOP and LOR files to applications (many-to-many).
- Phase 5 done except its gate. Phase 6 (visa, relocation, arrival) is next.
- The web bundle is about 610 kB (177 kB compressed); split it if first load feels slow.
- App icons are placeholders.
- The privacy policy is a draft (`draft-1`).

## Decisions

- **Free services only** (15 December 2026): Supabase Free, one Render free web service, Cloudflare free, Gmail app password, no domain.
- Multi-user, open sign-up, primarily for the owner.
- University and programme records are private per user.
- Proper FastAPI backend.
- OCR only; AI only if OCR fails, with approval.
- Issuer templates only for the owner's documents.
- US / Germany toggle; each user picks intake in the app.
- Visa and pre-departure in scope; AI agents after the core tracker.
- Full feature set of the original PRD kept, including its deferred items.
- No new branches; manual commits only.
- All colours in `web/src/styles/theme.css`; variables only elsewhere.
- The user's tasks are tracked in `docs/owner-actions.md`.

## Open

- Screens in `designs/` for unbuilt phases (universities, finance, calendar, visa, copilot, admin and others): follow them when those phases are built.
- AI features for other users? (Suggested: off unless the admin enables them.)
- Where backups are kept.
- A free AI option (phase 7).
- Before deploying: run the job worker inside the API (free hosts have no worker), and measure OCR on the free server's 0.1 CPU.
