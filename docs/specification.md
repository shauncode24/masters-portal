# Project specification

Version 1, 15 December 2026.

## 1. Product

One place to store and track a whole Master's journey to the US or Germany, from the first marksheet until departure.

**Central idea:** enter once, reuse everywhere. The profile is the master record; comparisons, readiness checks and planning read from it.

**Principles:** deterministic code owns logic, dates and calculations. The user approves every irreversible action. Every important value shows its source and can be corrected. Guidance is never presented as official authority.

## 2. Users and accounts

- Multi-user with open sign-up. The primary user is the owner; the app is designed around the owner's needs.
- Open sign-up with bot protection. Login by email and password. No two-factor login and no email features (no verification, magic link, emailed password reset or email reminders): removed at the owner's request, 20 December 2026.
- An administrator can only be made by querying the database. Only an administrator can allow or disallow AI for an account, in the Admin screen or the database.
- Each user sees only their own data. Nothing is shared between users, including universities and programmes.
- Roles: **user** and **admin**. The admin manages accounts and sees system health and job failures. The app gives the admin no way to browse user data or documents.
- Per-user rate limits, storage limits and AI limits.
- Privacy policy and consent at sign-up (with separate consent for any AI processing), stated retention rules, self-service export of all data and files, and account deletion.
- No organisations, teams, invitations or sharing.

## 3. Country toggle

A global **US / Germany** toggle filters universities, applications, deadlines, checklists, costs and the dashboard. The profile and documents are shared. Target intake (term and year) is chosen per country in the app and can be changed; it decides which deadlines matter, which programmes surface and how timelines are built.

Country-specific workflows are configuration on a country-neutral core.

## 4. Profile

### 4.1 Onboarding
One guided flow: personal, 10th, 12th, B.Tech semesters, syllabus, tests, APS, SOP/LOR, experience, projects, preferences. At each step the user types or uploads. Every upload and field is optional.

### 4.2 Sections
- **Personal:** legal and preferred name, date of birth, contact details, residence, nationality, passport data (only when needed).
- **Education:** 10th, 12th, bachelor's. Grading scales are recorded as they are, with no assumed universal conversion.
- **Tests:** IELTS, TOEFL, GRE, DMAT and user-configurable names. Multiple attempts, section scores, expiry dates, a "score to use" flag, attached score reports.
- **APS:** its own section with the document.
- **Experience and projects:** roles, dates, outcomes, GitHub and portfolio links, optional attachments.
- **SOP/LOR:** storage only. Multiple files, each with a title and optional link to an application. No editor or version history.
- **Preferences:** countries, field, intake, budget.

### 4.3 Uploads and provenance
- Each input group has its own upload control (10th, 12th, each semester, each test, APS, SOP/LOR). Single values such as a test date may have one.
- Documents can be added or replaced at any time, including from the phone camera or photo library.
- An overview shows what is uploaded and what is missing.
- Each important value records its source: manual, extracted (with document and page) or external.
- Extracted values fill the form directly, marked as extracted, with a validation indicator and a link to the source page.
- Extraction never silently overwrites a value the user confirmed.
- Originals are never modified. Extracted data is stored separately.
- One document can serve many applications.

## 5. Document extraction

**OCR and rules only.** AI is used only if testing shows OCR is not good enough, and only after the owner approves.

1. Read the PDF text layer when there is one.
2. Otherwise run OCR (Tesseract), keeping confidence.
3. Detect layout and tables.
4. Classify the document by keywords and layout.
5. Extract fields with declarative issuer templates (patterns and table parsers), not per-issuer code.
6. Validate: marks do not exceed maximums, subject totals match the printed total, computed and printed percentage are compared, credits are summed, each semester GPA is recomputed.
7. Review in the editable form with links to the source page.

**Fallback:** the document is shown beside the form for manual entry, with a tool to box a region and OCR only that.

**Templates:** only for the owner's documents (own board, university, IELTS, TOEFL, GRE, DMAT, APS). Other users' unrecognised documents use the fallback.

**Files:** PDF and common image formats, HEIC converted on upload, size limits, private storage, encryption at rest, audit of uploads and replacements.

## 6. Marks

### 6.1 10th and 12th
- Any number of subject rows; add, remove, correct. Marks and maximum, or a grade.
- Percentage is computed automatically under a visible rule: all subjects, best of N, or excluding an additional or optional subject. The user marks which count.
- Printed percentage is stored beside the computed one; mismatches are flagged.

### 6.2 B.Tech
- Each semester has its own upload and rows: course name, code, grade or marks, credits.
- Each semester has a GPA field labelled by the university's convention (SGPA, SGPI or CGPA). Printed and computed values are both stored.
- Overall CGPA = sum(grade points × credits) / total credits.
- The grade-to-point scale is recorded once per user.
- Mismatches, missing semesters and missing credits are flagged. Missing credits are asked for, never invented.

## 7. Syllabus

1. Upload a semester booklet or full-degree syllabus.
2. Split into course sections by course-code headings, as a background job.
3. Match to marksheet subjects: exact code, then name similarity.
4. The user confirms anything below the threshold. Nothing is linked silently.
5. The original wording is kept.
6. It opens in an expandable view on the subject row and is evidence for prerequisite checks.
7. Flag subjects without syllabus and unmatched sections.

**Display and manual entry (owner's decisions, 16 December 2026).** Section text is shown without book lists and without the running header lines starting "SVU", and a table that runs over a page break is shown as one. "Check the matches" lists only sections waiting for approval. A subject with no syllabus can be given one: a section left over from the file, pasted text, or text read from a picture or short PDF. It is laid out by fixed rules (no AI), previewed before saving, and words that arrive out of order are not reordered. Any section can be corrected by hand (paragraphs and table cells); the original is kept and can be restored.

**Prerequisite areas** (for example, mathematics) are only suggestions showing source course and rationale: keyword rules first, the Research agent later. They are not listed on the Syllabus tab (owner's decision, 16 December 2026); they appear as evidence on a programme's subject-area requirement.

## 8. Universities and applications

### 8.1 Programmes
- Universities and programmes are separate records, private to each user.
- A programme stores degree, discipline, specialization, duration, language, intake, tuition and fees, admission requirements, application route (direct or uni-assist), opening date, deadlines and official links.
- Search and filter by country, university, programme, discipline, specialization, intake, duration, language and tuition.
- Entry is manual, later also by the Research agent from official public pages. Agent results stay pending until accepted.

### 8.2 Comparison
- Side by side: academic fit, tests, cost, course fit, application process, evidence.
- Eligibility comes only from explicit requirements: **Meets / Does not meet / Needs verification / Not specified**.
- Academic fit uses subjects, credits and syllabus text.
- Missing data is highlighted, never guessed. No admission-probability score and no separate academic-fit assessment.

### 8.3 Application tracker
- Configurable pipeline per programme: Interested, Shortlisted, Researching, Preparing, Submitted, Under review, Decision received, Archived.
- Deadline, portal link, fee, submission date, application ID, notes, status history.
- Status is updated by the user; agents may only propose changes.
- A task or calendar item can be created from a deadline.
- Offers are recorded with their conditions and deadlines.

### 8.4 Data quality
- Important requirements carry a source URL, last-verified date and ideally an evidence snippet.
- Official, third-party and AI-interpreted information stay distinct.
- The user can correct any value and flag it for rechecking.
- External web content is untrusted input.

### 8.5 Missing-document check
Compares attached documents with a programme's requirements and flags missing, expired, unreadable and incomplete items. Programme-specific exceptions can be recorded.

## 8a. German credit matching (owner's request, 16 December 2026)

German mode only. An estimate, never an admission decision.

- **Rules are typed by the user on each programme** (Credit match tab): subject areas with minimum ECTS and accepted topics, core and surplus flags, degree ECTS, conversion method, whether courses may be split, conditional admission and its limit, a core shortfall limit, grade rounding, an optional points system, and the source with the date checked. Nothing is specific to a university. Rules can be copied from another programme.
- **The user's side is entered once** (Profile, ECTS and topics): conversion method and graduation credits (the degree's ECTS total is worked out as 30 per semester of the degree, and can be overridden); per course its kind, status, weekly hours or official ECTS, and confirmed topics with their shares.
- The screens explain themselves: help buttons, labelled optional fields, and the credit status on each university card. Sections of a German programme page can be folded.
- Topics are suggested by fixed rules from syllabus unit hours or the course name. **Only confirmed topics count.** No AI.
- A programme may name required modules inside an area (ECTS and topic words). A module is met only if the courses cover at least the set share of its topics (50% by default) and carry enough ECTS.
- A course can be marked introductory or standard, and a programme can exclude introductory ones. Content taught twice is flagged; a programme rule can discount it, and you can correct the percentage.
- Syllabus units can be edited per course; their hours set the topic shares.
- Programme rules may also set the grade from the best N ECTS and the ECTS needed on the transcript to apply.
- The older subject-area eligibility requirement uses confirmed topics once you have them.
- Results: completed and running ECTS per area, shortfalls with no compensation between areas, the courses behind each figure, an outcome, points where the programme uses them, and a course-to-area form as a spreadsheet or print/PDF. A points figure is shown only where the user entered a points system.

## 9. Calendar and tasks

- Internal calendar.
- Items: application deadlines, test dates, document milestones, LOR follow-ups, fee reminders, visa, accommodation and travel.
- Tasks have priority, category, notes, recurrence and an application link. Complete, postpone, delete.
- Backward preparation timeline from a deadline. Task dependencies (for example, a document must be attached before an application is ready).
- Month, week and agenda views; agenda by default on phones. Filters by country, university, application and category.
- In-app, timezone-aware reminders.

## 10. Finance tracker

- Currencies: INR, USD, EUR.
- Stages: application, admission, visa and preparation, relocation, during study.
- Expense: title, category, amount, currency, date, status (estimated, planned, due, paid), notes; one-time or recurring.
- Linked to a university, application or country, with receipts (camera capture on phone).
- Overall, per-country and per-university budgets.
- Every conversion stores the rate and its date and is never presented as fixed.
- Missing costs are flagged, not assumed. Totals by category, country, university and stage.

## 11. Visa, pre-departure and arrival

- Source-linked, configurable checklists per country.
- **Germany:** enrollment, visa, blocked account, insurance, accommodation, registration.
- **US:** deposit, I-20, SEVIS, DS-160, F-1 appointment, onboarding.
- Each item: status, due date, notes, source, attachments. Custom items allowed.
- A relocation workspace. This is organisational support, not immigration advice.

## 12. AI agents (built after the core tracker)

| Agent | Responsibility |
| --- | --- |
| Orchestrator / Copilot | Chat grounded in the user's records; breaks goals into steps, delegates, manages context, requests approvals |
| Research | Finds programmes, extracts requirements from official pages, suggests prerequisite mappings |
| Document | Runs the extraction pipeline, surfaces validation failures, checks consistency and missing documents. Does not extract anything itself |
| Planning | Timelines, priorities, dependencies, deadline risk |
| Application | Readiness checks and checklists |

- Agents use the same permissioned tools as the UI, under the user's own access.
- Long work is queued with visible progress.
- Answers cite the record or official source behind them.
- **Automatic:** summarise, classify, propose tasks. **Needs approval:** sending email, paying fees, submitting applications, legal or visa declarations.
- Changes to important records are reviewable and logged. A submission is never claimed without reliable confirmation.
- Inputs, actions, outputs, approvals and failures are recorded. Rate limit and spend cap apply.

## 13. Later additions

- **Email:** Gmail by OAuth, classification, per-application timelines, reviewed draft replies, Communication agent. Public use needs Google's verification and security assessment.
- **Advanced applications:** per-application workspace, document bundles, uni-assist and VPD routes, portal submission tracked separately from readiness, optional browser automation.
- **Offer comparison:** weighted and transparent, without unsupported rankings.
- **Integrations:** Google Calendar sync, iPhone web push, cloud storage, currency data.
- **Semantic search** with pgvector, if needed.

## 14. Rules across modules

- Status changes propagate to the tracker, dashboard and calendar.
- Significant actions are logged.
- Official pages are the primary reference links.
- Clear empty states; optional fields are never forced.
- The same data on every device: a change appears elsewhere after a refresh or live update (live updates optional).

## 15. Screens

Dashboard, My Profile, Universities, Calendar, Finance, AI Copilot, Settings. Sign-up, login and an admin screen. Global search.

## 16. Acceptance criteria

**Platform**
- The public site requires login for every data route.
- A request with no session, or another user's identity, reads nothing from database or storage.
- A push to `main` deploys frontend and backend; schema changes apply through migrations; invalid tokens are rejected.
- The same data appears on laptop, tablet and phone.
- The app installs from Safari on iPhone, opens standalone and works after sign-in.
- A backup restore has been rehearsed. Export and deletion work.

**Profile and documents**
- Onboarding works with or without documents; supported documents fill fields that can be reviewed and corrected.
- Percentages, semester GPAs, credits and CGPA are correct and mismatches are flagged.
- Syllabus sections are matched with confirmation and viewable on the subject, on the Syllabus tab. The B.Tech tab does not mention the syllabus (owner's decision, 16 December 2026).
- A document photographed on a phone goes through the pipeline.

**Universities, calendar, finance**
- Programmes can be added or discovered, shortlisted, compared and tracked, with sources and verification dates.
- Missing documents are identified per programme.
- Calendar, tasks, dependencies and reminders work across timezones.
- Expenses and budgets work in INR, USD and EUR with dated rates.

**Agents**
- They answer from the user's records, propose actions and require approval for sensitive ones, with a full audit log.

## 17. Success measures

Share of applications managed here; less re-entry; extraction accuracy and correction rate by document type; mismatches caught; syllabus match rate; missing items found before deadlines; tasks on time; requirements with source and date; time to add a programme; zero unauthorised access; share of use on the phone.

## Changes agreed on 20 December 2026

- A test attempt is filled in (values and score report) in a dialog before it is added.
- No file keeps older versions: replacing one moves the old file to the bin.
- CGPA can be switched between credit weighted (default) and the plain average of the semester GPAs; the choice applies everywhere the CGPA is used.
- Semester marksheets follow the same rule as 10th and 12th below; a course listed by both the old and new file keeps its syllabus link and ECTS details.
- 10th and 12th marksheets keep no older versions. Replacing or deleting one removes it (to the bin) with its older versions and clears everything entered for that standard, typed values included, after a confirmation. While another file for it remains, only the values read from the removed one are cleared.

## Changes agreed on 18 December 2026 (audit follow-up)

These override the sections above where they differ.

- **SOP and LOR (4.2, 8.3):** a file counts for an application only when it is attached to that application's checklist item. Other documents still attach by themselves.
- **CGPA (6.2):** a semester with no grades at all is still running and is left out; a partly graded semester still blocks the CGPA.
- **Applying (8.3):** setting a stage to Applied or Under review with items still open asks for confirmation and lists them.
- **Reminders (9):** in the app, and by email when the user switches it on.
- **Budget (10):** one overall budget, edited from Preferences or Finance. Country plans are alternatives, so it applies to whichever is shown.
- **Removing:** programmes, files and expenses go to a bin for 30 days. A removed programme takes its unpaid application fee with it; a paid one is kept.
- **Exports:** calendar as `.ics`, expenses as CSV.
- **Admin (2, 15):** accounts (email, dates, storage) and failed jobs; delete an account. No access to records.
- **AI Copilot (12):** built as [copilot-plan.md](copilot-plan.md) describes, on Groq's free plan only, for admin accounts and those an admin enables. The other agents are not built.
- **Adding through the Copilot (19 December):** a university and programme can be added from rough text, as a card the user must accept.
- **Pasted requirements (7):** the AI may read requirement text the user pastes, into suggestions the user adds one by one. Document extraction stays OCR and rules.
