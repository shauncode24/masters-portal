# Connectivity plan: one app, no isolated sections

Written 16 December 2026 after a read-only review of the whole project. Nothing here is built yet.

**Goal.** Enter a fact once; every screen that needs it shows it, updates with it and warns about it. No section holds data that another section could use.

## 1. Decisions

| # | Question | Decision |
| --- | --- | --- |
| 1 | What do the finance totals count? | **Logged expenses only.** A programme's own estimate (tuition, living, contribution) stays on the programme page and is labelled as an estimate. The two are never silently added. |
| 2 | Should uploads tick things off by themselves? | **Yes, automatically** (rules in 3.2). |
| 3 | Duplicate programme fields | **Claude's call:** policy fields say *whether* something is asked; requirements say *how much*. Details in 3.5. |
| 4 | Accepting an offer | **Ask first.** It shows a list of proposed changes; nothing is created until the owner confirms. |
| 5 | Field of study and countries considered | **A real use.** Field of study drives matching and defaults (3.5). "Countries considered" is replaced by the toggle, which is now strict (1.3). |
| 6 | Fee expense edited by hand | **The application's fee follows it** (4.1). |
| 7 | Passport warning window | **6 months** before the intake and before any visa appointment (5.4). |
| 8 | US / Germany toggle | **Strict, 100%.** The other country does not appear anywhere, not even as an option (1.3). |
| 9 | Programmes know what you have | **Dynamic.** Nothing is typed again if the app already holds it (2.5). |
| 10 | GRE and GMAT in Germany mode | **Stay visible** in both modes (1.3). |
| 11 | Moving a programme to the other country | **Supported**: "Move to the other country" on the programme page (1.3). |
| 12 | Recommenders | **People, kept once and attached to many applications** (2.5). |
| 13 | Anything not decided above | **Claude decides from its own research and the specification**, and records the choice in section 6. No further questions to the owner. |

## 2. Rules for every change in this plan

These come from [CLAUDE.md](../CLAUDE.md) and the specification.

- Auto-ticking never overrides what the owner set by hand. Every automatic change records that it was automatic (`auto` flag or a history note) and the owner can undo it. Automation only moves things **forward to "drafted" or "done by the app's own evidence"**, never to "final" or "submitted".
- Calculations stay deterministic backend code. No LLM.
- Every new table or column: a Supabase migration, Row Level Security, an entry in `USER_TABLES` ([export.py](../api/app/services/export.py)), an isolation test, and regenerated `web/openapi.json` and `api-schema.d.ts`.
- No colour values outside `theme.css`.
- Missing data is flagged, never guessed or counted as zero.
- After each phase: update [progress.md](progress.md), run API tests, typecheck, web tests, `check:colors`.

## 3. Phases

Order matters: phase 1 first (everything else relies on it; 1.3 is the strict country mode), then 2 (including 2.5, programmes that know your profile) to 6 in order. Each phase ends in a state that can be committed.

### Phase 1. Foundation: refresh and country

**1.1 One shared refresh (review A1).** Replace the four separate invalidation helpers (`useProfileChange`, `useRefresh`, `useUpdateMe`, `useFinanceAction`) with one `refreshAfter(area)` that takes the area changed and invalidates its dependents.

| Changed | Refreshes |
| --- | --- |
| profile | programmes, programme, compare, summary, calendar, syllabus, finance |
| programme / application / requirement / checklist / recommender / funding | programmes, programme, compare, tasks, summary, calendar, reminders, finance, profile (uploads overview) |
| finance (expense, budget, rates) | finance, calendar, summary, programme (fee, budget check), profile (receipts) |
| preferences (budget, intake, country, field) | me, finance, programme, programmes, summary, profile |
| tasks | tasks, programme, summary, calendar, reminders |
| documents | profile, programme, summary, finance (receipts), syllabus |

Keep the 30 s `staleTime`; the map covers cross-area changes. Add a test per row that the listed keys are invalidated.

**1.2 Country-aware dashboard and search (review A2, E29).**
- `GET /api/planner/summary` takes `country`; pipeline, upcoming, attention and open tasks follow the global toggle.
- Dashboard budget card passes the country to the finance summary.
- Calendar scope defaults to the global toggle (the dropdown stays as an override: "this country / both").
- Search gets a "this country / both" switch, default both.

**1.3 Strict country mode (decision 8).** With the US toggle on, nothing that belongs to Germany is visible, and the other way round. Profile data of the hidden country is **kept, not deleted**; it comes back when the toggle is flipped, and the export always contains everything.

*One country configuration.* A single backend table (mirrored to the web through the API, never duplicated by hand) says what belongs to which country. Every screen and every endpoint reads it.

| | Germany only | US only | Both |
| --- | --- | --- | --- |
| Tests | dMAT | | IELTS, TOEFL, GRE, GMAT, PTE, Duolingo (see question 4 in section 6) |
| Profile sections and uploads | APS (section, wizard step, upload slot, overview, completeness) | | personal, 10th, 12th, B.Tech, syllabus, SOP/LOR, experience, projects, preferences, passport |
| Application | uni-assist route, APS flag, ECTS, German grade conversion, semester contribution, blocked account | Common App style portals, credit hours, proof of funds, SEVIS / I-20 / DS-160 steps | |
| Finance | Germany starter costs, EUR defaults | US starter costs, USD defaults | budgets by stage |
| Preferences | German intake row | US intake row | field of study, budget |

*Where the strictness shows:*
- **Country choices disappear.** Everywhere a country is picked today (programme form, expense sheet, budget scope, requirement defaults), the active country is set and shown as a plain fixed label ("United States" or "Germany"), with **no input**. Only one option exists.
- **Profile and wizard:** the other country's section (APS, in US mode) is missing from the tab list, wizard steps, uploads overview, missing-document counts, the completeness percentage, search results and dashboard attention. dMAT is absent from the test dropdown and the test list in US mode; a saved dMAT result stays stored but is not shown.
- **Preferences:** only the active country's intake row is shown. "Countries you are considering" is removed (the toggle is the choice; existing values are ignored).
- **Universities, calendar, finance, dashboard, search, compare:** only the active country. Calendar and search lose their "both countries" override. The finance budget screen shows only the active country's budget row and starter costs.
- **Enforced on the server, not only hidden in the browser.** The active country comes from the saved preference. List endpoints, the calendar, summary, search, finance, uploads overview and profile sections filter by it, and a write that names the other country is rejected with a plain message ("Switch to Germany to add this."). This also covers an old browser tab left open on the other country.
- **Switching** is immediate (already optimistic) and refreshes every area through the map in 1.1. Anything saved as "all countries" (budgets by stage, tasks with no application, passport, shared tests) stays visible in both.
- **Deep links** to something in the other country (a dashboard link, a bookmark, a calendar item) open a page that says "This belongs to Germany" with a one-click switch, never the other country's data.

*Moving a programme to the other country (decision 11).* The programme page has "Move to Germany" or "Move to the United States" (the other country only). It first shows a preview of what will change, and nothing is applied until confirmed (same ask-first rule as 4.4):
- Kept as they are: name, degree, discipline, dates, tuition and other amounts, notes, requirements, tasks, funding, fit items, status history, files.
- Changed: the university's country; the currency defaults are offered but amounts are never converted automatically; linked expenses move to the new country.
- Cleared or re-evaluated with a visible list: country-only fields (route uni-assist or direct, APS flag, semester contribution, credit unit, German grade scale), country-only checklist items (APS) are removed, and the new country's usual items are added without touching existing ones.
- The programme then belongs to the new country and disappears from the current toggle view; the page offers "Switch to Germany to see it".
- An activity entry records the move, so it is visible and can be moved back.

*Tests:* with the US toggle on, a test walks every endpoint and fails if any German record, dMAT, APS or German option appears; the same for Germany.

**Done when:** editing CGPA changes the eligibility on an open programme page without a reload; flipping the toggle changes every screen and the other country leaves no trace.

### Phase 2. Documents and letters (review B1 to B4)

**2.1 One document list per application.** Today three lists overlap (requirements of kind "document", the application checklist, profile uploads). The **checklist becomes the single list**.
- Migration: `application_document` gains `profile_slot` (nullable: `school10`, `school12`, `transcripts`, `syllabus`, `aps`, `sop`, `lor`, `passport`, or null for items with no profile file such as a CV not yet uploaded) and `status_source` (`manual` or `auto`).
- Requirements of kind `document` are migrated into checklist items (same slot, `required`, `waived` becomes not required) and the kind is retired from the add form. Eligibility and the missing-document check read the checklist: an item with a `profile_slot` is "met" when the profile holds that upload.
- `STANDARD_DOCUMENTS` get their `profile_slot` set.

**2.2 Auto-ticking rules (decision 2).**
- A file uploaded to a linked slot moves the item `not_started` to `drafted` (`status_source = auto`).
- Deleting that file moves an auto-set `drafted` back to `not_started`. A manually set status is never touched.
- `final` and `submitted` stay manual (a file existing does not mean the owner approved it).
- A file that failed reading (`unreadable`) shows a warning on the item, status unchanged.
- Transcripts: drafted when every semester has a file.

**2.3 SOP and LOR linked to applications (spec 4.2; review B2).**
- **Built differently:** no `application_file` table. `application_document.document_id` points a checklist item at a profile file, so many items can point at the same file, and `recommender.document_id` does the same for letters.
- Profile SOP/LOR tab: each file shows "Used for: N applications" and a picker. Application checklist item shows the chosen file with a link, and the SOP item's status follows 2.2.
- Remove the "comes with the application tracker" note.

**2.4 Recommenders tied to letters (B3, B4).**
- `recommender` gains `document_id` (the LOR file received). Attaching a file sets status `submitted` and `submitted_on` if they were not set by hand.
- Recommender dates (`requested_on`, `due_on`) join the calendar as "Letter due: name" and "Follow up: name" (follow up 7 days after `requested_on` when still `requested`), and the dashboard attention list when overdue.

**Done when:** uploading a 12th marksheet ticks "drafted" on every application that lists it; a letter file attached to a recommender marks it received; the programme overview counts come from one list.

**2.5 Programmes that know what you have (decision 9).** The principle: the app already holds your marks, tests, files, letters, experience and preferences, so a programme **reads** them. You only type what is specific to the programme (its requirements, dates and costs), and nothing the app can work out.

*A "You have / You need" view on every programme (list card and page).* Computed live from the profile, never typed:
- **Have:** CGPA and the converted grade, each test with its score and date, uploaded documents, letters received, months of experience, APS (in Germany mode).
- **Need:** each requirement or checklist item that is not met, with the reason ("GRE: no result", "Transcripts: semesters 5 and 6 not uploaded", "IELTS expires before the deadline") and a link to the exact place to fix it.
- The list gets a sort and filter on it ("closest to ready", "missing something I can fix today").
- A cross-programme summary: "GRE is missing for 4 programmes", "1 letter blocks 3 applications", so one upload shows its effect everywhere.

*Created automatically, not by pressing a button (undoable, labelled):*
- Adding a programme creates its checklist for the active country (today a manual "Add the usual documents" button), linked to your uploads (2.1, 2.2), and the standard fee expense once a fee is entered (4.1).
- Setting a deadline builds the backward task timeline (today a button), tied to real state (3.1).
- New programme form starts from what the app knows: intake from preferences, currency and credit unit from the country, discipline from your field of study, portal account from your last application on the same portal.
- A second programme at the same university inherits the university's data (city, website, logo, portal, account) and offers "copy requirements from another programme at this university".
- A test, file or letter added to the profile later is reflected in every programme at once (1.1); nothing is re-entered.

*Recommenders become people, not per-application rows.* A `recommender` is kept once (name, role, email, the letter file when received) and **attached to as many applications as needed**, each attachment with its own asked / due / received dates. Adding the third application does not mean typing the same three referees again. This changes the data (decision 12): a `recommender` table for the person and an `application_recommender` table for each attachment. Existing per-application recommenders are migrated: rows with the same name and email become one person with several attachments.

*The test picker (5.2), checklist slots (2.1) and the requirement form* offer only what exists or applies to the active country, with the values filled from the profile where possible (for example the test name and your current score shown next to the minimum being entered).

*Rule:* a value the app derived is shown as derived and is never saved over something you typed; a value you typed always wins (decision 2's undo rule).

**Done when:** adding a new programme shows, without any typing beyond its name and requirements, what you already meet and what is missing; uploading a missing file changes that on every programme; adding a second application at the same university or with the same referees asks for nothing already known.

### Phase 3. Tasks and status ripple (review B5 to B8)

**3.1 Tasks tied to real state.** Timeline tasks already have a `template_key`. Add an evidence rule per key:

| Template key | Done automatically when |
| --- | --- |
| `confirm` | all requirements verified within 180 days and recheck flag clear |
| `lor` | every non-declined recommender is `requested` or later |
| `sop` | the SOP checklist item is `drafted` or later |
| `documents` | every required checklist item is `final` or `submitted` |
| `review` | stays manual |
| `fee` | fee status paid or waived (or the linked expense is paid) |
| `deadline` | application status is `submitted` or later |

- Task gains `auto_done` (bool). The owner can reopen it; a reopened auto task is not auto-completed again until its condition changes.
- Completing a task by hand when its evidence is not met shows a one-line warning ("2 documents are not final"), not a block.

**3.2 Status ripple.** `change_status` triggers, in one place:
- to `submitted`: set `submitted_on`, close the deadline and fee tasks per 3.1, mark checklist items `submitted`, stop deadline attention.
- to `decision`: already done on offer entry.
- offer `response = accepted`: **ask first** (see 4.4).

**3.3 Readiness everywhere (B7).** Show `ready` on the programme overview, on list cards, and as a dashboard attention line when a deadline is within 14 days and the application is not ready, with the list of what is open.

**3.4 Intake mismatch (B8).** Programme page and list card warn when its intake differs from the target intake for its country; the list filter "My intake" uses the chosen intake.

**3.5 Field of study (B9, decision 5).** "Countries considered" is replaced by the strict toggle (1.3). Field of study gets a real use:
- New programme form: discipline starts as the field of study.
- Programme list and cards: a "Matches my field" chip when the field's words appear in discipline, specialization or name (case-insensitive word match), plus a "Matches my field" filter, on by default and easy to switch off.
- Dashboard: programmes outside the field show a muted note instead of being hidden.
- The profile completeness no longer counts "countries".

### Phase 4. Finance and programmes (review C10 to C16)

Decision 1: totals count **logged expenses only**. So this phase makes the logging effortless and the two numbers honest, instead of merging them.

**4.1 Application fee: one source, kept in step.**
- The application's fee fields stay the place to enter the fee. A linked `application_fee` expense is created and kept in sync automatically when a fee amount is entered (status `planned`, date = deadline); the manual "import fees" button is removed.
- Fee marked **paid** on the application sets the expense paid (with its dated rate lock). Expense marked paid sets `fee_status = paid` and `fee_paid_on`. Waived removes the planned expense.
- If the owner edits the expense by hand (amount, currency or date), the **application's fee follows it** (decision 6), and the application shows "from your expense". Entering a different fee on the application afterwards updates the expense again; the last hand edit wins and is recorded in the activity feed.

**4.2 One cost calculation.** `cost_estimate` (programme page) and `programme_costs` (finance Programmes tab) become one function in the backend. The finance tab uses each programme's saved `living_cost_monthly`, includes `semester_contribution`, and keeps its "try a figure" box as an override that is clearly marked as not saved.

**4.3 Honest labelling (decision 1).**
- Dashboard budget card and Finance Overview say "Logged expenses" and show a second line "Programme estimates are on each programme" with a link to the Programmes tab.
- Programme cost block says "Estimate from your figures; log expenses to count it in Finance".
- Awarded funding: shown on the Finance Programmes tab as a note per programme, not netted from logged totals.

**4.4 Accepted offer: ask first (decision 4).** When an offer's response becomes `accepted`, a sheet opens: "Accepting X. Create these?" with checkboxes, all unticked until chosen or all ticked by one button:
- stage to `enrolled` (or leave at decision);
- planned expenses from the programme's own figures (enrollment deposit when entered, first semester tuition, semester contribution, blocked account / proof of funds from `funds_proof_amount`), each with its amount, currency and date, only where the figure exists. Missing figures are listed as "amount not entered" rather than created at zero;
- tasks: pay the deposit by the reply deadline, start the visa checklist (once phase 7 exists);
- set the target intake for that country to this programme's intake if it differs.
Nothing is created without confirmation; declined offers offer only "archive the other applications for this country?" the same way.

**4.5 Starter costs.** When the owner has accepted a programme, starter rows for that country can be filled from its figures through the same ask-first sheet (4.4). Without one, they stay empty as today.

### Phase 5. Remove duplicate entry, tighten matching (review A3, D17 to D24)

**5.1 Decision 3: policy says whether, requirements say how much.**

| Fact | Where it is entered | Change |
| --- | --- | --- |
| Minimum grade | policy field `min_gpa` with its scale (converted to the programme's scale) | The "Minimum CGPA" requirement kind is removed from the add form. Existing `cgpa` requirements are shown as before and offered "Move to the grade rule" (copies into `min_gpa` when empty). |
| GRE, GMAT | policy `required / optional / not accepted` | A score minimum is a **test requirement** (kind test). The policy check ("required, result in profile") and the requirement check (score at least X) both show, each once. The form hints "Add the minimum score under Requirements". |
| APS | policy flag `aps_required` | Becomes a checklist item with slot `aps` when set (phase 2); the separate document requirement is gone. |
| Language tests | requirement | Unchanged. |
| Documents | checklist (phase 2) | Single list. |

**5.2 Test picker (D19).** Requirement form's test name becomes a picker of the tests in the profile plus the standard names, with variants mapped to one family (IELTS Academic = IELTS; TOEFL iBT = TOEFL) in one backend table. A requirement whose name matches nothing says "No test with this name in your profile (did you mean X?)".

**5.3 Better test logic (D18, D20).**
- Warn when a result expires before the application deadline or the test-score deadline.
- On a requirement, show which attempt was used and, if another attempt would meet it, say so (information only; the "score to use" flag stays the owner's choice).

**5.4 Passport (D17).** Add to the calendar, and warn when it expires within **6 months** (decision 7) of the target intake or of any visa appointment date, whichever is earlier. The window is one constant in the country configuration so it can change later.

**5.5 Syllabus and courses into programme fit (D21).**
- Programme page shows, for each requirement of kind subject area, the credits found and the courses and syllabus sections behind them (data already in `Facts.areas`).
- `background_note` and fit items of type core course can be linked to a course or syllabus section from the profile (picker); linked items show the course, grade and syllabus text on the fit tab.

**5.6 Work experience (D22).** `work_experience_months` is compared with the months of experience in the profile (job and internship entries, overlaps counted once); result is an admission check with the figures shown. Projects do not count.

**5.7 Names and contact (D23).** Prefill `preferred_name` from the sign-up name and `contact_email` from the login email when empty (shown as suggestions, saved only when the owner keeps them).

**5.8 Which CGPA (D24).** The grade check says whether it used the computed or the printed CGPA and shows a flag when they disagree.

### Phase 6. Calendar, dashboard, search, links (review E25 to E31)

- **Calendar** adds: recommender due and follow-up (phase 2), passport expiry and warning window (5.4), target intake start, APS target dates, fee paid dates as done items, checklist document deadline per item. Task entries link to their application.
- **One source for "Coming up".** The dashboard stops merging profile dates in the browser; the backend calendar returns tests and passport dates too and the dashboard just reads it.
- **Attention list sorted by urgency** (overdue, then due soon, then setup items), with a "See all" page, and each item deep links to the exact record (programme tab, recommender, document slot, expense).
- **Pipeline card** shows all eight stages in a compact strip, plus "offers awaiting reply".
- **Search** covers requirements, notes, funding, recommenders, fit items, offers, expenses, checklist items, university names, and syllabus section text (title and code, then body). Results carry their country and link to the exact tab. Results are server side (`GET /api/search`) so it scales and respects the country switch.
- **Compare** adds rows: requirements met / not met list, deadline set, funding items, missing costs.

### Phase 7. Features built on this base (review F32 to F34)

- **Visa and relocation:** built from existing data: passport expiry, accepted offer, blocked account / funds proof, intake date; German and US checklists from the specification; items link to checklist documents, expenses and tasks the same way as phase 3.
- **Programme snapshot endpoint:** one read that returns everything known about a programme (requirements, checks, cost, dates, documents, tasks, offers). Phase 1 to 6 screens already use pieces of it; the Copilot will use the same call.
- **Activity feed:** read `activity_log` (and automatic changes from phases 2 to 4) into a "What changed" list on the dashboard and each programme, so automation is always visible and reversible.

## 4. Review item coverage

Every item of the review maps to a phase below.

| Review item | Phase |
| --- | --- |
| A1 shared refresh | 1.1 |
| A2 country on dashboard | 1.2, 1.3 |
| A3 duplicate entry | 2.1, 4.1, 5.1 |
| B1 checklist and uploads | 2.1, 2.2 |
| B2 SOP/LOR to application | 2.3 |
| B3 recommenders and letters | 2.4 |
| B4 recommender dates | 2.4, 6 |
| B5 timeline tasks | 3.1 |
| B6 status ripple, accepted offer | 3.2, 4.4 |
| B7 readiness | 3.3 |
| B8 intake mismatch | 3.4 |
| B9 field and countries | 3.5 |
| C10 fee sync | 4.1 |
| C11 totals vs estimate | 4.3 (decision 1) |
| C12 one cost calculation | 4.2 |
| C13 funding | 4.3 |
| C14 funding deadlines | 6 (calendar entries link to the funding row); applying stays outside the app |
| C15 accepted offer costs | 4.4 |
| C16 starter costs | 4.5 |
| D17 passport | 5.4, 6 |
| D18 expiry vs deadline | 5.3 |
| D19 test names | 5.2 |
| D20 attempts | 5.3 |
| D21 syllabus and fit | 5.5 |
| D22 work experience | 5.6 |
| D23 names and contact | 5.7 |
| D24 printed vs computed | 5.8 |
| E25 calendar gaps | 6 |
| E26 coming up | 6 |
| E27 attention order | 6 |
| E28 pipeline | 6 |
| E29 search | 1.2, 6 |
| E30 deep links | 6 |
| E31 compare | 6 |
| F32 visa | 7 |
| F33 data layer | 7 |
| F34 activity | 7 |
| New: strict US / Germany toggle (no trace of the other country, no country input) | 1.3 |
| New: programmes know what you have, nothing typed twice | 2.5 (with 2.1, 2.2, 4.1, 3.1, 5.2) |

## 5. Risks and checks

- **Phase 2.1 migrates data** (document requirements into checklist items). The migration must be reversible by export: take a backup export first and test the migration on the demo user (`scripts/demo_user.py`).
- **Auto changes surprise people.** Every automatic change writes an activity entry and shows a small "set automatically" label with an undo.
- **Cost labelling** must be tested with the phone width: two numbers (logged and estimated) side by side is where confusion would start.
- **Isolation:** each new table or column has a test that another user reads nothing; `application_document.document_id` and `recommender.document_id` must verify both rows belong to the same user (composite foreign keys, as the existing tables do).
- **Not verifiable by me:** the feel on a real phone, and the owner's real data. Each phase ends with an owner check list in [owner-actions.md](owner-actions.md).
- **The strict toggle hides data**, so the export and account deletion must still include and remove both countries; a test checks it.
- **Derived values** (2.5) must look different from typed ones, so you can always tell what was worked out from what you entered.

## 6. Choices made by Claude (decision 13)

The owner asked not to be asked anything further. These were decided from the specification, the code, and common practice, and can be changed later by saying so.

- **Shared tests:** IELTS, TOEFL, GRE, GMAT, PTE and Duolingo show in both modes; only dMAT is Germany-only. Passport and the personal, school, bachelor, syllabus, SOP/LOR, experience and project sections are shared.
- **Hidden means not rendered and not returned.** Hidden-country records are never deleted, never counted, and never offered as a choice.
- **Auto-created items** (checklist, fee expense, task timeline) are created once; if you delete one by hand it is not recreated.
- **A programme's intake mismatch** is a warning, never a block.
- **Recommender migration:** same name and email (case-insensitive) become one person; different details stay separate people.
- **Field-of-study match** is a plain word match (no AI), so it can miss synonyms; the chip is a hint, the filter is easy to turn off.
- **Order of the work:** phases as listed. Each phase is committed by you, as the project rules require, and ends with an entry in `progress.md` and a short check list in `owner-actions.md`.
- **No new paid or external services:** everything uses the existing free stack. Search is the database's own full-text search, with no external service.
- **Dates and windows:** the passport window is 6 months (decision 7); source verification stays 180 days; follow-up on a letter request is 7 days.

There are no open questions.
