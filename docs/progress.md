# Progress

Update this after any task that changes something.

## Current state (15 December 2026)

**University record made complete and the pages redesigned (16 December 2026, not committed).** Migration `20261219000000_university_details.sql`: logo; department, credits (ECTS or credit hours); admission policy (minimum grade with scale, lowest pass grade for the German conversion, GRE/GMAT policy, APS, work experience, background note); extra deadlines (documents, letters, test scores, scholarship, decision); portal, account reference (never a password), fee status; semester contribution, living cost, blocked account / proof of funds; thesis and internship; test section minimum and validity window on requirements; new tables `application_document` (checklist with not started / drafted / final / submitted), `recommender`, `funding`, `fit_item`; stage `enrolled`. Backend: grade conversion (modified Bavarian formula) and policy checks in `services/eligibility.py` (counted in the eligibility bar), cost estimate against the budget in `services/universities.py` (only entered figures; missing ones listed, awarded funding only), extra deadlines in the calendar, new routes in `routers/universities.py`, export and isolation seed updated. Web: the list is cards with an overview strip, search and sort; the programme page is a stage stepper, summary tiles and six tabs (Overview, Admission, Application, Money, Fit, Tasks & decision) in `pages/universities/detail/`; the form is seven collapsible sections with a section index and a sticky save bar. Checked: 11 new API tests, planner and isolation tests, full API suite (358 before the new tests), typecheck, 35 web tests, Edge screenshots at 1280 and 390 px. Not checked: dark theme, a real phone, the US-specific flow by eye. `check:colors` reports `api/app/pipeline/boxes.py:54` (not from this change).

**Profile matched to the setup wizard (15 December 2026, not committed).** Projects gained a README box with "Add a README file"; Experience gained the Job/Internship type (also shown in the list); both editors now run the wizard's checks (type chosen, project description, links look like web addresses, end date after start). Tests: "Add test" uses the wizard's dropdown and opens the new test's editor at once; the test editor works out the overall score from the parts (IELTS, TOEFL, GRE, DMAT, PTE) and checks each part's range and step, as the wizard does. 10th/12th Subjects table and Details follow the Semesters declutter (fill panel and Result unchanged). The wizard is still lighter than the profile on purpose (no APS status or applied date, contact details, address, subjects or courses). Typecheck and 35 web tests pass; not checked in a browser.

**B.Tech Semesters section decluttered (15 December 2026, not committed).** `BachelorSection.tsx`, `Documents.tsx`, `rows.tsx`. Summary table shows one figure (the computed SGPA, falling back to the printed one) instead of Printed and Computed. The blue upload bar is a single row once a file is there (file name, View, Replace, delete; no Uploaded pill, Download, Read again or "Filled N of N" line). Course rows: filled values read as plain text and become a box on click (`QuietCell`); no Source column, no per-row Confirm (a warning icon shows only when a value looks wrong); wider code, narrower course; Marks columns appear automatically when marks exist, otherwise "Add marks columns". The printed SGPA is a short tinted bar. Typecheck passes; not checked in a browser.

**Errors and web addresses (15 December 2026, not committed).** A red error now disappears as soon as the person types, picks an option or chooses a file (`Notice` in `components/ui.tsx`; `persistent` keeps two factual warnings). The API's generic 422 "Check the values you entered." is replaced by named messages built from the validation details (`lib/api.ts`: field names, too long, not a date, not a number, out of range, and messages for 403, 404, 409, 413, 429, 5xx). The wizard checks before sending: test name and section ranges, job or internship, project name and description, link, end date after start date, file type and size (`fileProblem` in `lib/profile.ts`, used by every upload). Web addresses are taken as typed ("example.com", "www.example.com/a") and saved as https:// (`lib/url.ts`, `UrlField`; used by the wizard, the Experience tab and the university forms). Checked in Edge: precise error, clears on typing, saves `www.google.com` as `https://www.google.com`.

**Wizard round 2 (15 December 2026, not committed).** Tests, SOP/LOR, Experience and Projects now take several entries each (saved ones listed above the form with Edit and Remove, "Save and add another"). Tests: a styled dropdown (IELTS, TOEFL, GRE, DMAT, PTE, Duolingo, Other) opens that test's own section boxes and calculates the overall score (`lib/testScores.ts`, tested: IELTS mean rounded to half bands, TOEFL and DMAT sums, GRE Verbal plus Quantitative, PTE mean). Letters: file plus a required title each. Experience: Job or Internship, own letter per entry. Projects: description and optional README (pasted, or a .md/.txt read in the browser). Migration `20261218000000_experience_type_readme.sql` adds `employment_type` and `readme` to `experience_project`; schemas, `openapi.json` and `api-schema.d.ts` updated. All selects in the wizard use a custom dropdown. The overall score is worked out in the browser for display and saved with the test; move it to the backend if you want it authoritative. Not checked: saving an experience or project through the running API (the API image must be rebuilt first), uploads per entry, phone width.

**Sign-in, sign-up and a new setup wizard, from the owner's screenshots (15 December 2026, not committed).** `AuthLayout` is now a split screen (form left, pitch and example card right, footer links; colours unchanged, no theme button). Sign-up gained a Name field (kept as the display name on first wizard open). The old guided setup (the full profile tabs) is replaced by `pages/onboarding/` (`Wizard.tsx`, `steps.tsx`, `parts.tsx`): a sticky header with the 11 steps (Personal, 10th, 12th, B.Tech, Syllabus, Tests, APS, SOP/LOR, Experience, Projects, Preferences) and one centred column per step: upload box, file line ("N values filled in"), "or type it in", fields, Back / Skip / Continue. It uses the same API calls as the profile tabs. A new account with an empty profile is sent to the wizard from the dashboard; finishing or "Finish later" stores `onboarding_step = 'done'` (`resumeStep` in `lib/me.ts` ignores it). Checked: typecheck, 30 web tests, Edge screenshots of login, sign-up and wizard steps against the local stack with the demo user. Not checked: a real new-account run, uploads through the wizard, phone width, the Turnstile widget (off locally). The AI-processing sign-up checkbox in the screenshot is not built (extraction is OCR only).

**OCR made robust for marksheets and tables, with the first real templates (15 December 2026, not committed).** The owner's three real marksheets are scans with no text layer (a Cambridge IGCSE statement, a CBSE class 12 certificate on tinted paper with a guilloche border, a Somaiya grade card with a ruled table), and the old reader (grayscale, one pass) mangled two of them. Now: `pipeline/prepare.py` straightens tilted pages (`straightened`: projection-profile deskew, up to 8 degrees) and makes a cleaned copy (`cleaned`: lightest colour channel so red and pink drop out, paper evened out, local black and white, long ruled lines erased; numpy and Pillow only). `pipeline/read.py` reads the plain page first and, only when its average confidence is under 90, also reads the cleaned copy in normal and sparse mode and keeps, row by row, the reading with most confident words (sparse mode recovers rows such as TOTAL that the layout step drops). Table borders and replacement characters are dropped, rows are grouped by median height so one tall stray mark cannot split a row, and Windows code-page output is decoded. Templates (`api/templates/`: `cambridge-igcse.yaml`, `cbse-class12.yaml`, `somaiya-grade-card.yaml`) gained `repair` (fix 0/U, 1/L, A1/At by a code shape, only when exactly one fix fits) and `continued` (a wrapped course name). **Result on the three real samples, on Windows and in the Linux image:** every subject or course row of all three is read with correct code, name, marks or credits and grade, the semester credit total checks (21) and the printed SGPI is found; the class 12 and Cambridge printed totals are not checked (none printed). Also tested on the samples rotated 1 to 2 degrees, shrunk, JPEG-compressed and dimmed. Tests: `tests/test_ocr.py` (14, no database; includes real OCR on a tinted ruled table and a 3 degree tilt that the old reader got 0 of 4 rows on, and the real templates against invented noisy lines). New dependency: `numpy`. Not verified: through the running app with a real upload (rebuild the images first), a real phone photo (perspective, shadows), the free host's speed (a poor page now runs up to three Tesseract passes, roughly 3 to 10 seconds here), and a scanned syllabus.

**Test reports read: IELTS, dMAT, GRE (15 December 2026, not committed).** New templates `ielts-trf.yaml`, `dmat-certificate.yaml`, `gre-score-report.yaml` (kind `test`). Reader changes: text-layer words are stripped (the eTRF had trailing newlines); pictures embedded in text PDFs are read too (`_picture_words`, using `dark_ink` so only truly dark digits survive), which recovers the dMAT module scores that are images; a shaded grey box reader (`pipeline/boxes.py`, used by `_read_boxes`) finds grey score boxes on poor pages, reads them on contact sheets (at most 3 extra Tesseract calls) and places each value beside its label (the clearer IELTS certificate keeps its band scores in such boxes). Templates: `repair` also works on sections, the first matching field rule and first rule per section name win, and `totals.sections` checks a printed total against the sum of sections (dMAT 153 + 150 = 303). Result on the current samples: IELTS certificate date, overall 5.0 and Listening 4.0, Reading 4.5, Writing 5.5, Speaking 5.0 all correct; dMAT date, score 303, Core 153, Subject 150, total check passes; GRE date and 164, 161, 4.5 (a misread 45 is repaired); marksheets unchanged. Limits: a very blurry low-resolution IELTS image was unreadable (scores and date left empty, not guessed), GRE reads only the first history row, Cambridge board shows as Cambridge Assessment. A poor page now runs up to 3 passes plus at most 3 box-sheet calls. Tests: `tests/test_ocr.py` now 27. Not yet done: re-check in the Linux image with the new code; per-row credits x grade points check and grade-from-points for the semester (offered, awaiting your go-ahead).

**Phase 5 (syllabus) built, not committed (15 December 2026).** Migration `20261217000000_syllabus.sql` (`syllabus_section`; unique `(id, user_id)` on `academic_course`; requirement kind `subject_area` with a `subject_area` column). Backend: `pipeline/syllabus.py` (split and match), `pipeline/areas.py` (keyword areas), `services/syllabus.py`, `routers/syllabus.py`, a `syllabus` worker job started by every upload to the syllabus slot (and by "Split again"), `Facts.areas` in `services/eligibility.py`. Web: the Syllabus tab (files, check the matches, subjects with expandable text and "No syllabus" flags, prerequisite areas), a syllabus line on each saved subject row of the B.Tech tab, and a "Subject area" requirement in the programme form. Rules: a code match is shown for review, anything weaker waits for confirmation, nothing is linked silently; decided sections survive a re-split; keyword areas never decide eligibility. Checked: 14 syllabus tests, web test, typecheck, colour check. Not checked: the owner's real syllabus (gate), a scanned (OCR) syllabus, long files, a real phone.

**Phase 4 (finance) built, not committed (15 December 2026).** Migration `20261216010000_finance.sql` (expense, budget, exchange_rate; RLS; in export; isolation seeded). Backend: `services/finance.py`, `services/rates.py` (Frankfurter client, dated lookup, per-user store), `routers/finance.py`. Web: `/finance` with Overview, Expenses, Budgets, Programmes, Rates, and a real budget card on the dashboard. Rules: nothing converts without a stored rate; amounts left empty are flagged, never guessed; a paid expense keeps the rate of its payment date; typed rates are never overwritten by fetched ones; receipts use document slot `receipt:<id>`; starter costs carry no amounts. Due or planned payments show in the calendar and overdue ones in dashboard attention. Checked: 13 finance tests, typecheck, 29 web tests, colour check, Edge screenshots (desktop, 360 px, dark). Not checked: totals by hand (gate), real phone, Frankfurter outage in the browser.

**Phase 1 is built and pushed (`a21043e`), not deployed. Phase 2 is built, tested on the local stack and committed and pushed (`c9df645`). Its templates now exist for the three samples; the accuracy gate waits for the owner's check in the app.**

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

**Reading documents (OCR).** The backend reads uploads on school10, school12, semester, test and APS slots (text layer, then OCR, then YAML templates; values are marked as read and never overwrite confirmed ones). Templates now exist for the owner's 10th (Cambridge IGCSE), 12th (CBSE) and semester 1 (Somaiya) marksheets, so those fill automatically once the images are rebuilt; any other document says "not read automatically yet" and you can box an area in the viewer to read just that. Next step: upload the three real files in the app and confirm the fields (the accuracy gate). Passport, syllabus, SOP, LOR and experience files are stored only (no reader is planned for them in the spec).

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

## Interface polish pass (16 December 2026, not committed)

UI only, no backend change. Programme form and tabs use smaller fields; styled `ChoiceField` replaces browser datalists; the Stage select sits at the top of the programme page and form (no focus ring); "Pending from research" hidden for now. Finance overview rebuilt with Panels and Tiles (month-by-month chart above spend vs budget), tab strip without scrollbars, Add expense and Add task dialogs share one grouped layout. Settings is now Panel based (Account, Appearance, Your data, Security) with label-left and control-right rows (`SettingRow`). Review queue (`pages/profile/Uploads.tsx`) now has summary tiles, a "Needs your review" panel and an Uploads panel. Checked in Edge at 1280px; dark theme and phone not yet checked.
