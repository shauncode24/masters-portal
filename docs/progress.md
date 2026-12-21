# Progress

Update this after any task that changes something.

## Current state (15 December 2026)

**CI failure fixed (21 December 2026, not committed).** On GitHub the only failing test (1 of 535) was `test_a_ruled_table_is_found_and_read`: the runner's Tesseract read the code "CS101" as "Cs101". The test now compares the code column ignoring letter case (the table, cells and rows still must match exactly); no application code changed. Checked: `tests/test_grid.py` (6 passed) locally. Not rerun on GitHub.

**Settings file tidied (21 December 2026, not committed, owner's request).** `.env.example` is shorter and grouped: the optional settings that only repeat code defaults (`RATE_LIMIT_PER_MINUTE`, `BACKUP_KEEP` and others) are listed in one closing comment, and `BACKUP_PASSWORD` is now in the file. The two empty lines CI fills (`SUPABASE_SECRET_KEY=`, `FIELD_ENCRYPTION_KEY=`) are unchanged. In the owner's `.env` only the unused `VITE_SIGNUP_ENABLED` was removed. `.env.production` was not touched.

**README rewritten (21 December 2026, not committed, owner's request).** `README.md` now covers what the app does, stack, layout, local run, development without Docker, `.env` settings, tests, free-host deployment, the manual hosted worker (`.\run-worker`, with the `RUN_WORKER` switch on Render), backups and restore, admin and AI setup, demo accounts, conventions, a documentation index and troubleshooting. Written from the repository's docs and scripts; nothing was run. The owner confirmed the app is deployed (README status updated).

**Subtle animations (20 December 2026, not committed, owner's request).** All pages, from `styles/index.css`: page blocks, tab contents, folds and dialogs rise or fade in (150 to 200 ms); controls ease on hover and press. Off with reduced motion. Checked: typecheck, web tests, colour check, build. Not looked at in a browser.

**Universities list redesign (20 December 2026, not committed, from the owner's screenshot).** Below the summary and deadline chart: stage tabs (only stages that hold something), a full-width search with Filters and Sort (new default "Needs you first"), filter chips, then one line per programme that opens to show requirements, credits, documents and letters. Lines for programmes being applied to start open. The Expanded/List switch is gone; Compare appears once a programme is ticked. Checked: typecheck, web tests, colour check, build. Not looked at in a browser.

**No preset list filters (20 December 2026, not committed, owner's request).** The universities list no longer starts filtered by your intake and field of study; both remain available under Filters. Checked: 41 web tests with a 30 s limit (some time out at the default 5 s when the computer is busy), build.

**Type sizes (20 December 2026, not committed, owner's request).** One scale on the universities list and every programme page section (see design.md), and list rows are centred vertically. Checked: typecheck, web tests, colour check, build. Not looked at in a browser.

**Add and edit programme stepper (20 December 2026, not committed, owner's request).** The side list of sections is now a short row of numbered dots joined by lines across the top; it stays under the top bar and scrolls sideways on narrow screens. Checked: typecheck, web tests, colour check, build. Seen by the owner on desktop before the last spacing change; phone width not checked.

**Programme page follow-ups and calendar (20 December 2026).** From the owner's screenshots: university name is the title with the course above it; smaller type on programme pages only (`.programme-page`); keyword course suggestions shown as a list; one recommender per row; Tasks and dates match the owner's design (the "Task for the deadline" button is gone); Decision and history restyled with sub-tabs; credit match rows line up. Calendar agenda month names are bold (that change is not committed). Checked: typecheck, 41 web tests, colour check, build, Edge screenshots of some tabs with sample data. Not checked: header and other tabs by eye, phone width, dark theme.

Fixed afterwards (20 December 2026, not committed): to-do, requirement and search links open the right sub-tab (the server sends `sub` with next actions and fit lines); offer search results open Decision & history; the official programme page link, university website link and field-of-study warning are back under the title; the unused `ReadinessBlock` and `matchHelp` are deleted. Checked: typecheck, 41 web tests, colour check, build, API tests of the university details file. Not looked at in a browser. Dashboard and calendar links still open the programme's Overview.

**Programme page content list (20 December 2026).** `docs/programme-page-content.md` lists everything the per-university page shows and lets you do, without layout or tabs, for an outside UI designer. It describes the page as built today.

**Programme page made lighter (20 December 2026, not committed, from the owner's audit 07).** Presentation only, nothing removed. Tab labels say what is left ("1 to check", "5 left", "6 open") instead of record counts. At a glance shows four facts per group until "Show all details"; dates on the same day are one stop and past ones fold away; next steps show three at a time; "You have / You need" gives counts instead of a percentage bar. Documents, recommenders and tracked requirements are one line each and open for details; portal, fee and confirmation are three folded groups. History and What changed start closed. Every section folds in both countries (also the blocks on ECTS and topics). Checked: typecheck, 41 web tests, colour check, Edge screenshots of Overview, Admission and Application with the demo account (Germany, desktop, light). Not checked: dark theme, phone width, US mode.

Not done from the audit: warning on impossible recommender dates (asked after submitted), a "user entered" source state, restructured Money, Credit match and Fit tabs, deposit tracking.

**Universities list (20 December 2026, not committed).** A View switch: Expanded (the cards) or List (one line each: rank, university, compare box; the programme name only when a university appears twice), remembered on the device. On the cards the university name is now the title, with the programme under it. Checked: typecheck, web tests, colour check. Not looked at in a browser.

**Experience and projects (20 December 2026, not committed).** Each role and each project is its own foldable card (title, then dates, type, organisation and role), with Edit on the card; the single list card is gone. Checked: typecheck, web tests, colour check. Not looked at in a browser.

**Tests tab (20 December 2026, not committed).** A test's parts sit side by side in one row. "Add test" and each test's "Add attempt" open a dialog (dates, parts, overall, score to use, score report); nothing is created until Add is pressed, and Escape or a click outside closes it, asking first if something was entered. The file is read after adding and fills only what was left empty; the attempt then opens for checking. Editing an attempt uses the same dialog (it no longer expands under its row), with its files, the document viewer, the read-value markers and Delete attempt. Escape on an open dropdown now closes only the dropdown. Checked: typecheck, 40 web tests, colour check. Not looked at in a browser.

**Header, profile and marksheets (20 December 2026, not committed, owner's request).** The top bar now has the same width and margins as the page. Profile: tabs stick under the top bar; the "Upload document" button is gone (uploads are still under Review queue); the passport section shows Valid, Expiring soon or Expired (worked out by the server, six months past the intake); "Values read from this file" and the "Filled N of N" sentences are gone. 10th and 12th keep no older versions: replacing or deleting a marksheet bins it and its older versions and clears everything entered for that standard, typed values included (with another file still there, only what was read from the binned one).

**No older versions; syllabus headings bold (20 December 2026, not committed).** Replacing any file now bins the old one (for a syllabus file, its sections go with it, after a confirmation); the "Older versions" list is gone. In syllabus text, module lines and rows and the main headings are bold. Syllabus tables no longer get empty sliver columns (near-identical column edges are now one edge), so the Total row lines up.

**Syllabus by semester (20 December 2026, not committed).** Each semester's subjects are in their own foldable panel showing how many lack a syllabus. A subject opens in a dialog (its syllabus text, or the ways to add one). That dialog and the semester one are wide and close on Escape or a click outside (asking first if something is unsaved).

**One file per place (20 December 2026, not committed).** "Add another file" remains only for SOP, LOR, experience and projects; elsewhere the file is replaced.

**CGPA method (20 December 2026, not committed).** A switch on the B.Tech CGPA panel: credit weighted (default) or the plain average of the semester GPAs. Saved with the account (`cgpa_method`), so eligibility and grade conversion use the same figure.

**B.Tech semesters (20 December 2026, not committed).** Semester marksheets keep no older versions either: replacing one blanks the semester, then courses the new file lists keep their syllabus and ECTS details and the rest are removed; deleting the last one removes the semester. The "Jump to" row is gone; a semester opens in a dialog (not a dropdown) with its figures, a link to its subjects on the Syllabus tab, and the document viewer inside it.

**Calculation warnings can be closed (20 December 2026, not committed).** Each has a close button; the choice is kept per device and a warning with new wording shows again. A closed warning also leaves the tab mark and the lists of things to check; on 10th and 12th, closing one also confirms the values read for that standard. Pointing at a marked tab opens a box with each cause and an Ignore button (ignoring unchecked values confirms them).

**Header and dashboard (20 December 2026, not committed, owner's request).** The theme button is the same height as the US / Germany switch. Dashboard: a thin full-width application readiness bar, with no text, on the heading divider; Coming up badges are Overdue, Due soon (7 days) or Upcoming (30 days), with none for term start or applications opening; the "What changed" section is removed (programme pages keep theirs). Its sections fade in one after another and its bars fill, unless reduced motion is on.

**Sign-up, sign-in and privacy page UI (20 December 2026, not committed, owner's request).** Every password field has a show/hide button (`components/Input.tsx`). Sign-up has two boxes: a required one for the Privacy and Data Retention Policy, and an optional one for AI processing (migration `20261231020000_signup_ai_consent.sql`, applied locally, records it). The privacy page uses the app's header and panels. Checked: typecheck, colours, 39 web tests, account and Copilot API tests (48), screenshots of sign-up and the privacy page.

**Full demo account for both countries (20 December 2026, not committed, owner's request).** `scripts/demo_full.py` creates (or resets) `demo.full@example.com` / `Demo-Pass-2027!`: full profile and documents, eight semesters, typed syllabus and German credit topics for every course, 7 US and 6 German programmes with checklists, recommenders, funding, fit items and offers, expenses, budgets, receipts, visa steps, tasks and instant Copilot answers. University names are real, every figure is invented. It waits when the API's rate limit is hit, so a run takes a few minutes. Run against the local app: all profile sections complete, no missing uploads. Not checked: the screens by eye. Also fixed: `demo_user.py` sent the old policy version (`draft-2`), so it and `demo_germany.py` could no longer run; they were not rerun.

**UI audit phase 3b and a pre-use audit (20 December 2026, not committed).** Phase 3b: `text-compact` replaces the one-off text sizes; spacing and card corners made regular; one "Saved / Deleted / Uploaded" message; compact empty states with actions; tooltips on icon-only buttons; required, error and disabled looks; "Values read from this file" so an extracted value can still be seen after correcting it; more links to where missing data is added. Audit fixes: the server's "today" followed UTC, so days left and overdue were a day off from midnight to 05:30 IST (now follows the device, `app/clock.py`, `X-Timezone` header); backups needed settings that were empty (they now default to the local app); the reminder test depended on the time of day. A backup was taken and its database restored into a throwaway database with matching row counts (files not rehearsed). Row Level Security is on every app table, the bucket is private, no secret is tracked, and only `/api/health` answers without login. Also fixed: on the 10th and 12th pages the file's reading status sat at the bottom once a file was attached; it now shows beside the results. Checked: full API suite 518 passed, 1 failed only because a browser walkthrough's worker was taking jobs from the same database (that file rerun alone: 28 passed); web typecheck, 39 web tests, colour check, build; in Edge every page for a new and a filled account, US and Germany, at 1366 and 390 px (and dark), with no script errors, sideways scrolling or unnamed controls; and sign-up, setup, add programme, task, expense, upload, view, delete, search, export and sign-in again. Not checked: a real phone, Firefox, a real Groq reply, reading the owner's real documents, email reminders (no SMTP set), keyboard-only use (phase 4).

**Exam requirements on the programme form (20 December 2026, not committed, owner's request).** Add any exam (IELTS, TOEFL, GRE, GMAT, PTE, Duolingo, DMAT, TestDaF, Goethe, or one you name); its parts open and every minimum, the overall included, is typed. Nothing is calculated. Migration `20261231010000_exam_section_minimums.sql` (applied locally); each part is checked against the profile. Stored as the programme's test requirements, so the Admission tab shows the same ones. Checked: related API tests (311), web typecheck, build, Edge (add, save, reopen).

**Programme Overview tab redesigned (20 December 2026, not committed, owner's request).** At a glance is at the top with grouped facts, "You have / You need" shows progress, fix cards and chips, next actions are tappable rows, dates are a side timeline. Only that tab changed. Checked: typecheck, web tests, colour check, build, Edge at 1366 (light and dark) and 390 px, Germany mode only.

**Universities UI phase built (20 December 2026, not committed).** Phase 5 of `docs/ui-audit-plan.md`. Migration `20261231000000_document_submission.sql` (applied locally): a checklist document now has preparation (not started, drafted, final) and submission (not submitted, submitted, accepted); the file state is worked out; two items on one list cannot share a name; old bin snapshots are converted on restore. Screens: summary cards, grouped next actions, all-met summary, Application tab with letters nested under one parent, Admission groups, tasks and history, Money, list, form on narrow screens. Checked: web typecheck, 39 web tests, colour check, build, Edge screenshots. API suite: 515 tests before the passport test; the one failure left, `test_reminder_emails_go_once_and_are_retried_after_a_failure`, is a time-zone effect (run after midnight IST, a task due "today" is not yet due in UTC); the test was not changed. Also fixed: an uploaded passport was not counted until the passport number was typed. The last fix was checked with the five related test files (107 passed), not the whole suite. Dark theme looked at on the Fit and Tasks tabs only. Not checked: a real phone, a real Groq suggestion card, Firefox.

**German credit matching built (16 December 2026, not committed, owner's request).** German mode only. Programme page: a "Credit match" tab where every rule is typed by the user (nothing university-specific). Profile: "ECTS and topics" (`/profile/credits`). Migration `20261225000000_credit_matching.sql` (applied locally). Code: `services/curricular.py`, `services/credits.py`, `pipeline/topics.py`, `pipeline/units.py`, `routers/credits.py`. On the first-year syllabus, unit hours are read for the theory courses; Engineering Drawing gives only 1 unit, and a few topic suggestions are wrong (chemistry shows 20% machine learning), which is why nothing counts until confirmed. Checked: new rule and endpoint tests, isolation tests, web typecheck, 39 web tests, build. Not checked: the screens in a browser, phone width, Docker images (rebuild needed).

**"How this works" guide redesigned (18 December 2026, not committed).** A wide window with a section list: the idea, three steps, converting credits, courses, what a programme requires, reading the result, how it counts and troubleshooting (`creditGuide.tsx`). The small "?" windows are unchanged. Formulas are written as stacked fractions in highlighted boxes, including the conversion line on "ECTS and topics" (new `formula` field in `GET /api/credits`; needs `.\run`). Checked: credit tests, web typecheck, 39 web tests, build, Edge at 1366 and 390 px. Not checked: dark theme.

**Credit matching made easier to follow (16 December 2026, not committed, owner's request, German mode only).** Help buttons (a full guide and one per box); course list on one line per course with column headings that mark optional fields; conversion box in one row with the sum written out; credit status on each university card and in the programme summary (`GET /api/credit-summaries`); every section of a German programme page folds; the rules form is now "What this university requires", with one row per subject and the rest folded. The demo account no longer sets a field of study, which hid two of its programmes. Checked: credit and isolation tests, web typecheck, 39 web tests, build, Edge at 1366 and 390 px with the demo account. Not checked: dark theme, a real phone, the US pages by eye. The course list is long on a phone.

**Degree ECTS worked out automatically (16 December 2026, not committed).** 30 ECTS for each semester of the bachelor's degree (from total semesters, else start and end year, else 240); the field on "ECTS and topics" is now an optional override. A figure saved earlier stays as the user's own. Migration `20261227000000_credit_auto_degree_ects.sql` (applied locally). Checked: credit tests (17), isolation tests, web typecheck, 39 web tests, build. Not checked: the field in a browser.

**Sample data for credit matching (16 December 2026).** `scripts/demo_germany.py` makes a separate invented account (`demo.germany@example.com`) with seven semesters, confirmed topics and four made-up German programmes; it only deletes its own account when rerun. Run against the local app, the four programmes gave the intended outcomes. Found: one semester with ungraded courses means no CGPA anywhere, so no German grade, which clashes with counting running courses (not changed; waiting for the owner's decision).

**Credit matching completed (16 December 2026, not committed).** Added required modules with coverage and depth check, repeated-content warning or discount, introductory level, unit editing, weekly hours from the syllabus, grade from the best N ECTS, transcript ECTS minimum, the older subject-area requirement using confirmed topics, and the course-to-area form (CSV and print/PDF). Migration `20261226000000_credit_matching_modules.sql` (applied locally). Checked: web typecheck, 39 web tests, build, Edge at 1280 and 390 px with a throwaway account (since deleted). Full API suite: see the next line. Not checked: dark theme, a real phone, Docker images (rebuild needed). Open: topic-suggestion accuracy needs a hand-checked list.
Full API suite: 440 passed, 1 failed (`test_second_factor_is_enforced_once_enabled`, `KeyError: 'id'`; the same failure recorded before credit matching was built, cause not looked into).

**Earlier the same day, the plan.** `docs/german-credit-matching-plan.md`: deterministic ECTS engine, topics suggested by rules and confirmed by the owner, AI only if a measured gate fails. Waits for the owner's approval and inputs (`docs/owner-actions.md`). Target programmes: TUM and TU Berlin; their official rules were read and added as section 3a, which changes course splitting and points scoring.

**Connectivity plan built (16 December 2026, not committed).** All seven phases of `docs/connectivity-plan.md` are implemented. Migration `20261220000000_connectivity.sql` (applied to the local database) adds checklist file links and `status_source`, `application.automations`, people (`referee`) behind recommenders, `task.auto_done/auto_hold`, fit item course/section links, and `visa_item`. Backend: the US / Germany toggle is strict and decided by the server (`countries.py`: other-country records are kept but not returned, writes naming the other country answer 409 `wrong_country`, DMAT and APS vanish in US mode); one automation pass after every change (`services/automation.py`: once-only checklist, fee expense, timeline and APS item; files tick checklist items; timeline tasks close and reopen from real state; every automatic change is written to the activity log); fee and expense follow each other both ways (`services/fees.py`); one cost calculation shared by the programme page and Finance; readiness, "You have / You need", intake, passport (6 months) and field-of-study warnings (`services/readiness.py`); accept-offer plan that asks first, move programme to the other country, copy requirements, CGPA rule to grade rule (`services/actions.py`); recommenders as people reused across applications; visa and relocation checklist (`services/visa.py`); server search (`services/search.py`) and activity feed (`services/feed.py`). Web: one shared refresh map (`lib/refresh.ts`) replaces the four separate invalidation lists; country pickers are fixed labels; the dashboard reads one country-aware summary (ranked attention, all eight stages, offers waiting, gaps, "What changed"); the programme page has You have / You need, warnings, checklist with files and auto labels, people picker, accept and move sheets, wrong-country page; new Visa page; Search uses the server. `import-application-fees` and the document and CGPA requirement kinds are retired (existing ones were migrated). The plan's `application_file` table became `application_document.document_id`. Checked: full API suite (389 passed, 0 failed), web typecheck, 39 web tests, build. Not checked: clicking through every screen in a browser, phone width, `scripts/demo_user.py` against the new rules (edited, not run), the Docker images (rebuild needed).

**University record made complete and the pages redesigned (16 December 2026, not committed).** Migration `20261219000000_university_details.sql`: logo; department, credits (ECTS or credit hours); admission policy (minimum grade with scale, lowest pass grade for the German conversion, GRE/GMAT policy, APS, work experience, background note); extra deadlines (documents, letters, test scores, scholarship, decision); portal, account reference (never a password), fee status; semester contribution, living cost, blocked account / proof of funds; thesis and internship; test section minimum and validity window on requirements; new tables `application_document` (checklist with not started / drafted / final / submitted), `recommender`, `funding`, `fit_item`; stage `enrolled`. Backend: grade conversion (modified Bavarian formula) and policy checks in `services/eligibility.py` (counted in the eligibility bar), cost estimate against the budget in `services/universities.py` (only entered figures; missing ones listed, awarded funding only), extra deadlines in the calendar, new routes in `routers/universities.py`, export and isolation seed updated. Web: the list is cards with an overview strip, search and sort; the programme page is a stage stepper, summary tiles and six tabs (Overview, Admission, Application, Money, Fit, Tasks & decision) in `pages/universities/detail/`; the form is seven collapsible sections with a section index and a sticky save bar. Checked: 11 new API tests, planner and isolation tests, full API suite (358 before the new tests), typecheck, 35 web tests, Edge screenshots at 1280 and 390 px. Not checked: dark theme, a real phone, the US-specific flow by eye. `check:colors` reports `api/app/pipeline/boxes.py:54` (not from this change).

**Profile matched to the setup wizard (15 December 2026, not committed).** Projects gained a README box with "Add a README file"; Experience gained the Job/Internship type (also shown in the list); both editors now run the wizard's checks (type chosen, project description, links look like web addresses, end date after start). Tests: "Add test" uses the wizard's dropdown and opens the new test's editor at once; the test editor works out the overall score from the parts (IELTS, TOEFL, GRE, DMAT, PTE) and checks each part's range and step, as the wizard does. 10th/12th Subjects table and Details follow the Semesters declutter (fill panel and Result unchanged). The wizard is still lighter than the profile on purpose (no APS status or applied date, contact details, address, subjects or courses). Typecheck and 35 web tests pass; not checked in a browser.

**B.Tech Semesters section decluttered (15 December 2026, not committed).** `BachelorSection.tsx`, `Documents.tsx`, `rows.tsx`. Summary table shows one figure (the computed SGPA, falling back to the printed one) instead of Printed and Computed. The blue upload bar is a single row once a file is there (file name, View, Replace, delete; no Uploaded pill, Download, Read again or "Filled N of N" line). Course rows: filled values read as plain text and become a box on click (`QuietCell`); no Source column, no per-row Confirm (a warning icon shows only when a value looks wrong); wider code, narrower course; Marks columns appear automatically when marks exist, otherwise "Add marks columns". The printed SGPA is a short tinted bar. Typecheck passes; not checked in a browser.

**University ranking and thin scrollbars (16 December 2026, not committed).** Migration `20261221000000_university_ranking.sql` (`university.ranking`, typed by the user); field in the programme form; shown on the cards and the programme page; "Best ranked" sort, unranked last. Scrollbars are thin and without arrows (`styles/index.css`).

**Deadline timeline on Universities (16 December 2026, not committed).** `pages/universities/Timeline.tsx`: one horizontal line with a stop per coming deadline, nearest first; 35 days or less shown in the danger colour; programmes without a date counted. Typecheck and web tests pass; not checked by eye in a browser.

**Layout fixes, resizable sidebar and same-day rates (16 December 2026, not committed).** Tab counts share the tab name's baseline; no stray scrollbar on the university and programme tabs. Programme cards show "Application documents" like the requirements column. Document and recommender rows redesigned. Desktop sidebar collapses and resizes (`lib/useSidebar.ts`, `components/SidebarHandle.tsx`). Rates use Frankfurter v2 (v1 only had the ECB rate, a day behind until the afternoon), show `1 USD = ₹…`, are refetched after an hour and from any page. Web typecheck, 39 web tests and the finance API tests pass; not checked by eye in a browser. `npm run check:colors` reports one older hit, `api/app/pipeline/boxes.py:54`.

**Errors and web addresses (15 December 2026, not committed).** A red error now disappears as soon as the person types, picks an option or chooses a file (`Notice` in `components/ui.tsx`; `persistent` keeps two factual warnings). The API's generic 422 "Check the values you entered." is replaced by named messages built from the validation details (`lib/api.ts`: field names, too long, not a date, not a number, out of range, and messages for 403, 404, 409, 413, 429, 5xx). The wizard checks before sending: test name and section ranges, job or internship, project name and description, link, end date after start date, file type and size (`fileProblem` in `lib/profile.ts`, used by every upload). Web addresses are taken as typed ("example.com", "www.example.com/a") and saved as https:// (`lib/url.ts`, `UrlField`; used by the wizard, the Experience tab and the university forms). Checked in Edge: precise error, clears on typing, saves `www.google.com` as `https://www.google.com`.

**Wizard round 2 (15 December 2026, not committed).** Tests, SOP/LOR, Experience and Projects now take several entries each (saved ones listed above the form with Edit and Remove, "Save and add another"). Tests: a styled dropdown (IELTS, TOEFL, GRE, DMAT, PTE, Duolingo, Other) opens that test's own section boxes and calculates the overall score (`lib/testScores.ts`, tested: IELTS mean rounded to half bands, TOEFL and DMAT sums, GRE Verbal plus Quantitative, PTE mean). Letters: file plus a required title each. Experience: Job or Internship, own letter per entry. Projects: description and optional README (pasted, or a .md/.txt read in the browser). Migration `20261218000000_experience_type_readme.sql` adds `employment_type` and `readme` to `experience_project`; schemas, `openapi.json` and `api-schema.d.ts` updated. All selects in the wizard use a custom dropdown. The overall score is worked out in the browser for display and saved with the test; move it to the backend if you want it authoritative. Not checked: saving an experience or project through the running API (the API image must be rebuilt first), uploads per entry, phone width.

**Grade cards read cell by cell (16 December 2026, not committed).** The semester 2 grade card gave 3 of its 10 courses: the full-page OCR lost single digits in the narrow columns, so the row pattern rejected the rows. Scanned pages now also have their ruled table found and read cell by cell (`pipeline/grid.py`; `grid`, `grid_columns` and `grades` in the Somaiya template; the line pattern is the fallback). Semester 1 and 2 both give 10 of 10 rows with grades, matching the printed credit totals. A subject and its tutorial are matched by code and name when re-read. A scanned marksheet takes about twice as long to read (about 35 seconds on this laptop). Checked: grid, OCR, layout, syllabus and profile tests, both real files. Not checked: through the running app, the Linux image.

**Grade card reading hardened for new sheets (16 December 2026, not committed).** Small photos are enlarged before the table is read, a row with faded rules is no longer skipped, codes are read twice, each row is checked against its credits × points column, and doubtful rows are named in a warning instead of dropped. Tried on both real grade cards, each also tilted, at 150 dpi, JPEG, darkened and blurred: sharp copies were right; every run with a wrong or missing value showed a warning; blurred copies are not usable (most grades missing, "check every row"). Only two real sheets exist, so an unseen one is not guaranteed. Not covered by any check: a grade letter misread as another valid letter, or a code misread the same way twice. Checked: full API suite, 402 passed, 1 failed (`test_second_factor_is_enforced_once_enabled`, `KeyError: 'id'`, cause not looked into). Not checked: through the running app, the Linux image.

**Editing a syllabus section (16 December 2026, not committed, owner's request).** An opened section has a pencil: paragraphs and table cells are edited in place, rows can be added, emptied lines are dropped, and the original can be restored. Edits are stored beside the text that was read (`edited`, migration `20261224000000_syllabus_edited.sql`, applied locally) and survive "Split again". Checked: 43 syllabus, planner and layout API tests, typecheck, 39 web tests. Not checked: in a browser.

**Syllabus clean-up and manual entry (16 December 2026, not committed, owner's requests).** Book lists and "SVU" header lines no longer show; tables split by a page break are joined (`pipeline/tidy.py`, `layout.py`). "Check the matches" shows only suggestions. Subjects without a syllabus get "Add syllabus" (`pipeline/typed.py`, `POST /api/syllabus/typed/read|preview` and `/courses/{id}/typed`, migration `20261223000000_syllabus_typed.sql`, applied locally). An opened syllabus has "Remove this syllabus". Checked: all 18 courses of the Year 1 file show no header or book list; 103 syllabus, layout, table, profile, OCR and planner API tests; typecheck; 39 web tests. Not checked: in a browser, reading a real photo, the owner's third-year file (not provided).

**Syllabus subject list (16 December 2026, not committed, owner's request).** Each subject is one row: its name opens the linked section text, so the name is not repeated underneath. Checked: typecheck, 39 web tests. Not checked: in a browser.

**B.Tech course rows (16 December 2026, not committed, owner's request).** Tighter rows, and the B.Tech tab no longer mentions the syllabus (no per-course link or status, no file count line). Syllabus text is read on the Syllabus tab. Checked: typecheck, 39 web tests. Not checked: in a browser.

**Semester 5 grade card (16 December 2026, not committed).** It gave 1 of 10 courses with no warning: the scan leans by less than page straightening corrects, which broke the thin lines between courses. The table is now levelled before its lines are found. A "3!" course (online, taken elsewhere) is saved with grade "Credit": its credits are kept and it stays out of the SGPI and CGPA calculation. The table's TOTAL row checks the credit sum, and a warning says so when no total can be read. A subject and its tutorial in one semester are no longer flagged as a repeated course. Semesters 1, 2 and 5 each give all 10 courses; on semester 5 the printed SGPI is not read, and Computer Networks carries a needless code warning.

**Syllabus sections shown as printed (16 December 2026, not committed).** Opening a section now shows its tables and headed paragraphs, read from the PDF's ruled tables on request (`pipeline/layout.py`, `blocks` on the section detail). A file without "Course Code" tables, or a scan, still shows plain text. Checked: layout and syllabus tests, the real file through the API, typecheck, syllabus web test. Not checked: in a browser.

**Prerequisite areas removed from the Syllabus tab (16 December 2026, not committed, owner's request).** UI only: the backend still works them out for a programme's subject-area requirement.

**Syllabus sections: delete, later matching, tighter rows (16 December 2026, not committed).** A section can be deleted and stays deleted when the file is split again (migration `20261222000000_syllabus_removed.sql`, applied locally; `DELETE /api/syllabus/sections/{id}`). Saving a semester, by hand or from a marksheet, now matches waiting sections; linked and user-decided ones are untouched. The rows under "Check the matches" are compact. Checked: 242 syllabus, isolation and OCR API tests, typecheck, web tests (some time out at random on a busy machine and pass on rerun). Not checked: in a browser; the full API suite.

**One upload layout (16 December 2026, not committed).** `components/profile/Documents.tsx` has a single layout (the `compact`, `prominent`, `rename` and `dropOnlyWhenEmpty` variants are gone): heading, drop area (always shown), then file rows with name and rename pencil, View, Download, Replace, Read or Split again, delete. All-good result lines and the Uploaded tag are hidden; problems still show. Checked: typecheck and web tests; not looked at in a browser.

**Slimmer drop areas (16 December 2026, not committed).** Every drop area built on `components/profile/Documents.tsx` has less padding, and the file title field uses 13px text. Checked: typecheck and web tests; not looked at in a browser.

**One look for uploads (16 December 2026, not committed).** Every file upload (profile tabs, finance receipts, setup wizard) has the same tinted heading as the marksheet fill card. The README file link stays a text link. Checked: typecheck and web tests; not looked at in a browser.

**Syllabus files card trimmed (16 December 2026, not committed).** One row per file (View, Replace, Split again, delete); the repeated result line, the footnote and the Uploaded tag are gone; Download stays. Checked: typecheck and web tests; not looked at in a browser.

**Every profile section folds (16 December 2026, not committed).** All cards on the profile tabs now collapse from their header, as the 10th and 12th details and subjects did (`components/rows.tsx`: folding is the only behaviour). They start open, typing survives folding, and pressing a header control opens the card. Checked: typecheck and 39 web tests; not looked at in a browser.

**Syllabus extraction tuned to the owner's real first-year syllabus (16 December 2026, not committed).** `samples/Year_1_Syllabus.pdf` (50 pages, text layer) first gave only junk sections (`PO10` to `PO12`) and took 689 seconds. Now: codes such as `216U06C101` are recognised; where a booklet prints "Course Code / Name of the Course" above each course, only those headings count; page footers are dropped; the syllabus job no longer OCRs pictures inside text pages; a subject with no section of its own takes the one with its code (the Maths I tutorial row). Result: all 18 courses found in about 12 seconds; all 10 rows of the semester 1 grade card are covered. The five first-semester-style lab entries hold only their scheme table, as the booklet prints no contents for them. Checked: syllabus and OCR tests, and the real file through upload, worker and database. Not checked: the screens with this file.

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
- The privacy policy is a draft (`draft-2`).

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
- Where backups are kept.
- AI Copilot: built, waiting for a Groq key and a live check (see the section above and `docs/owner-actions.md`).
- Before deploying: run the job worker inside the API (free hosts have no worker), and measure OCR on the free server's 0.1 CPU.

## Interface polish pass (16 December 2026, not committed)

UI only, no backend change. Programme form and tabs use smaller fields; styled `ChoiceField` replaces browser datalists; the Stage select sits at the top of the programme page and form (no focus ring); "Pending from research" hidden for now. Finance overview rebuilt with Panels and Tiles (month-by-month chart above spend vs budget), tab strip without scrollbars, Add expense and Add task dialogs share one grouped layout. Settings is now Panel based (Account, Appearance, Your data, Security) with label-left and control-right rows (`SettingRow`). Review queue (`pages/profile/Uploads.tsx`) now has summary tiles, a "Needs your review" panel and an Uploads panel. Checked in Edge at 1280px; dark theme and phone not yet checked.

## AI Copilot (18 December 2026, not committed)

All five phases of [copilot-plan.md](copilot-plan.md) are built. Migration `20261229000000_copilot.sql` (applied to the local database): chats, messages, suggestion cards, `role.ai_enabled`.

- **Backend:** `agents/` (`guard` outbound filter, `views` allowlist, `groq`, `chat`, `tools`, `instant`, `requirements`, `dates`, `store`), `routers/copilot.py`. The AI is off without consent and `GROQ_API_KEY`, and only for admin or enabled accounts; 60 requests per user a day.
- **Web:** `/copilot` (instant answers, chat, weekly summary, task cards, "What the AI saw", three sharing switches), "Paste requirements" on a programme's Admission tab, "Ask about this" links, a Settings section, "Allow AI" on Admin, privacy policy `draft-2`.
- **Checked:** API suite 506 passed, 1 failed (`test_second_factor_is_enforced_once_enabled`, the known local two-factor setting); web type check, 39 unit tests, colour check, build; Edge at 1366 and 390 px and dark theme against a fake Groq.
- **Not checked:** a real Groq call (no key in `.env`), so answer quality, tool calling and the real limits are untried; a real phone; the Docker images; a hosted deployment. The "Try again" button was added after the browser run.
- **Limit:** the filter removes known formats and your own stored values; a private detail typed in other words can still get through.

## Copilot fixes and additions (19 December 2026, not committed, owner's requests)

- **Fixed:** every money question crashed the API (the Copilot asked Finance for a period that does not exist), shown in the browser as "Can't reach the server". The Copilot now uses the period the Finance page opens on (first semester).
- **Screen:** answers type out a few characters at a time, about four times faster after the owner asked (not with reduced motion) and sit in a bubble; the chats column can be widened or hidden.
- **Add a university:** rough text in the chat becomes a card; nothing is saved before "Yes, add it". The AI may tidy names, degree and city; year, deadline, money and web address are kept only if typed. Migration `20261230000000_copilot_programme.sql` (applied locally).
- **Checked:** Copilot and isolation tests (265), web type check, 39 web tests (one timed out once on a busy machine, then passed three times), colour check, build, Edge at 1366 and 390 px with a fake Groq. **Not checked:** the real Groq model filling the card, the full API suite, a real phone.
- **Seen:** a word of your account name inside a university name is removed before sending (the demo accounts do this).

## Screenshots retaken (19 December 2026)

207 desktop light screenshots of every page, tab, dialog and state are in `../screenshots/desktop-light/` (outside the repository). Copilot answers in them come from a stand-in, not Groq. Seen while taking them: Settings > Security still says "No AI in use", which is out of date now the Copilot exists (not changed).

## Audit follow-up (18 December 2026, not committed)

The findings of [audit-2026-12-18.md](audit-2026-12-18.md), implemented together. Migration `20261228000000_audit_followups.sql`.

- **Fixed:** duplicate and drifting recurring tasks; orphaned fee expense; confirmation before Applied; no automatic SOP/LOR; input and date checks; activity filtered by country with no dead links; checklists update after OCR; duplicate upload refused; one budget; programme form width on phones; unsaved changes (pages, Back button, task and expense dialogs); wording, header, navigation and layout items.
- **Added:** email reminders, encrypted backup with a rehearsed restore, next actions per application, 30-day bin, quick add, `.ics` and CSV export, visa step notes, date and attachments, email change, currency and time zone preferences, admin screen, "I have checked this" for requirements.
- **For hosting:** worker can run inside the API (`RUN_WORKER`), Content-Security-Policy, pages loaded on demand.
- **Not built:** AI Copilot and research agents (no AI service chosen), deployment itself, final app icons.
- **Corrected from the audit:** Germany "Left in budget" was not a bug: US and Germany are alternative plans sharing one budget. Only the label changed.

Decisions made without asking (change any of them): reminders by email, not push; the CGPA rule above; unpaid fee removed with its programme, paid fee kept; SOP and LOR chosen per application; the budget stored once, in preferences.

Checks after the work: API tests 460 pass, 1 fails (`test_second_factor_is_enforced_once_enabled`: the running local Supabase still has two-factor switched off; restart it with `npx supabase@3.6.0 stop` then `.\run`). Web: type check, 39 unit tests, colour check and build pass. Browser check in Edge at 1366 and 390 wide: no sideways scrolling; unsaved-change prompts, dialogs, quick add, apply confirmation, bin restore, downloads and visa notes work. Encrypted backup and restore rehearsed into a scratch database. Not tested: a real phone, real email delivery, the changed email address flow, Germany mode in the browser, a hosted deployment.

## UI/UX audit plan (19 December 2026)

The owner's UI/UX audit was checked against the code and turned into [ui-audit-plan.md](ui-audit-plan.md): four phases, what is already done, and the decisions taken. No code changed. Next: phase 1.

## UI/UX audit, phase 1 (19 December 2026, not committed)

- **AI privacy:** removed the stale "No AI in use" row; one wording for what is sent (`ALWAYS_SENT` in `lib/copilot.ts`), now including offers, recent chat messages, requirements, visa steps and pasted text. Privacy policy is `draft-3`, so everyone is asked to accept it again.
- **Buttons:** blue primary everywhere, `tertiary` and `dangerOutline` variants, `size="sm"`, 44 px on phones. `PageHeader` removed in favour of `PageHead`.
- **Setup:** ticks and "x of 11 filled in" follow what is really saved, a line under Skip, and a summary at `/onboarding/done`.
- **Profile:** "To check" state, grouped tabs, clearer active tab.
- **Forms:** server errors show under the field on the programme form, task and expense dialogs; two-step on and off confirm the result.
- **Left for later:** Settings, Profile and the dialogs can still show two blue buttons at once (header Save and section Save).
- **Checked:** web type check, colour check, build, 39 web tests, full API suite (510 passed), Edge at 1366 and 390 px with a throwaway account (since deleted). Not checked: dark theme, a real phone, a real Groq call, Docker images.

## UI/UX audit, phase 2 (19 December 2026, not committed)

- **Add a programme:** Required/Optional on each section, the footer names which required field is missing, the section in view is highlighted, Stage moved into the Programme section.
- **After saving:** the programme page says whether it is ready to apply, lists up to three open items and links to them.
- **AI Copilot:** one card for chat and composer, fewer suggestions at once, quick answers fold away, a plainer "What the AI saw".
- **Waiting:** the structure of AI answers waits for a live Groq key.
- **Checked:** web type check, colour check, 39 web tests, build, Edge at 1366 and 390 px with a stand-in for Groq and a throwaway account (since deleted). No API code changed. Not checked: dark theme, a real phone, a real Groq call.

## AI Copilot redesign (19 December 2026, not committed, owner's mockup)

- **Layout:** new heading, conversation without a surrounding box, composer at the foot, chat history with dates and sharing toggles on the right.
- **Answers:** AI or records label, "Records used" links, suggestion cards with Approve, Dismiss and Edit, "What the AI saw" opens in place.
- **Removed:** the drag-to-resize and hide control on the chat list, and quick answers inside a started chat (they show in an empty chat).
- **Changed from the mockup:** the privacy line says programmes, deadlines and checklist are always sent. "Move a task" cards are not possible yet: the Copilot can only add.
- **Checked:** web type check, colour check, 39 web tests, build, Edge at 1366 and 390 px and dark theme with a stand-in for Groq. No API code changed. Not checked: a real phone, a real Groq call.
- **Follow-up (owner):** the page is one screen tall with the conversation scrolling inside it, and the message box text is centred.
- **Follow-up (owner):** 4 px scrollbars; in the right column only the chat list scrolls, so sharing and the privacy line stay on screen (checked at 900, 730 and 620 px tall).
- **Follow-up (owner):** the privacy line moved under the message box in small type, giving the right column more room.
- **Follow-up (owner):** the Copilot heading now lines up with the other page headings.

## UI/UX audit, phase 3 (19 December 2026, not committed)

- **Dashboard:** next-action card, items labelled by what they ask for, attention first on phones, automatic changes folded and grouped, file names in the feed.
- **Fixed:** two requests at once could log the same automatic tick twice (test added).
- **Finance:** empty months shown as zero, selectable chart months with a text table, neutral category colours, warnings first.
- **Review queue:** tiles filter, uploads grouped, "Review" opens the section at the flagged value with the document beside it.
- **Profile uploads:** "Add another file", result before the file on 10th and 12th, semester jump list.
- **Calendar:** "More options" in the task dialog, stronger view switch, shorter week with a list below.
- **Visa:** heading aligned with other pages, progress bar, Overdue and Next, finished steps folded, "Usually after", "Added by you".
- **Settings:** Delete account on its own at the foot.
- **Checked:** web type check, colour check, 39 web tests, build, Edge at 1366 and 390 px with a throwaway account (since deleted). Full API suite: 513 passed. Not checked: dark theme on these pages, Germany mode, a real phone.
- **Follow-up (owner):** the estimated cost panel is back to its earlier layout; Finance > Programmes is now a compact table; collapse arrows sit at the far end of every card and row header, after any file button.

## Final audit and fixes, 20 Dec 2026 (not committed)

An audit of the whole app, then fixes for what it found.

- Money: US proof of funds is a one-off blocked-account cost (migration `20261231030000_audit_fixes.sql` corrects rows already written); an accepted-offer plan cannot be applied twice; programme costs no longer count linked expenses twice; deleting a paid fee expense marks the fee unpaid.
- Data safety: deleting and restoring a marksheet brings the typed values back; restoring a receipt re-links it; the worker purges the bin after 30 days; a failed upload removes its stored file; the export streams and includes binned files.
- Correctness: "ready to submit" now also needs requirements met, nothing blocked and no missing or expired document; automatic ticks only touch the chosen country; TOEFL scores on different scales show "verify"; renaming a university leaves no empty one.
- Screens: corrected delete, budget and finance wording; "Requirements not entered"; one open-item count; empty programme facts on one line; stepper fits a laptop; next deadline shown once; a "More" phone tab; phone fixes for CGPA, calendar filters and the cash-flow chart.
- Sign-up: passwords need letters and numbers, and changing one needs a recent sign-in (local config; hosted project is on the owner list).
- Tests: `api/tests/test_audit_december.py` covers the backend faults.

Left as they are: every save still re-syncs all of the chosen country's applications, and some reads write (speed and tidiness, no wrong results seen); uploaded certificates stay "drafted" until you mark them final (your earlier choice that the app never ticks "final"), now worded "Check and mark final"; the backups are yours to replace.

## Deployment check (20 December 2026)

- Deployment guide corrected: Render's free web service blocks SMTP ports, so email reminders stay off when hosted there (in-app reminders work); removed the paid Supabase advice; sign-in is by password.
- No code changed. Not yet deployed.

## Two-factor and email removed, sign-up open (20 December 2026)

- Owner's decision. Removed two-factor login, password reset, magic link and email reminders (screens, API, settings, SMTP). Migration `20261231040000_no_email_no_two_factor.sql` deletes enrolled factors and the reminder functions; applied locally.
- Sign-up is always shown (`VITE_SIGNUP_ENABLED` is gone). Changing the sign-in email takes effect at once. In-app reminders and the captcha stay.
- Admin is still set only by a database query; only an admin can switch AI for an account (no change needed; tests added).
- A forgotten password is set by a database query ([deployment.md](deployment.md), step 2).
- Deployment guide: `db push` needs `--remote`, as this CLI version targets the local database by default.
- Light is now the default theme, whatever the device is set to (owner's request).
- Renamed to Ascendence with the owner's logo: icons, browser title, install name, sign-in and sidebar logo, Copilot prompt, calendar export.
- Icons regenerated from `assets/logo.png` (the source to use from now on). `api/pyrefly.toml` added for the editor's import errors; not yet confirmed in the editor.
- Hosted OCR is slow on the free CPU share. `OMP_THREAD_LIMIT=1` added to the API image; the gain is not yet measured.
- `run-worker.cmd` runs the worker on the owner's computer against the hosted database (`scripts/hosted_worker.py`, values from `.env.production`).
- Fixed a circular import that stopped `python -m app.worker` from starting (the API was unaffected); test added. `run-worker --check` still fails until `.env.production` has a valid `DATABASE_URL`.
